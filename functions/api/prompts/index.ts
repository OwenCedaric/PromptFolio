interface Env {
  DB: any;
  SITE_PASSWORD?: string;
}

export const onRequestGet = async (context: any) => {
  try {
    // Check Authentication
    const authHeader = context.request.headers.get('Authorization');
    const clientToken = authHeader ? authHeader.replace('Bearer ', '') : '';
    const isAuthenticated = context.env.SITE_PASSWORD && context.env.SITE_PASSWORD.length > 0 && clientToken === context.env.SITE_PASSWORD;

    // Construct Query
    // If authenticated: Fetch ALL.
    // If NOT authenticated: Fetch ONLY non-private.
    let query = "SELECT * FROM prompts";
    if (!isAuthenticated) {
        query += " WHERE status != 'PRIVATE'";
    }
    query += " ORDER BY updatedAt DESC";

    const { results } = await context.env.DB.prepare(query).all();

    // Parse JSON strings back to objects and Integers back to Booleans
    const prompts = results.map((row: any) => ({
      ...row,
      tags: JSON.parse(row.tags as string),
      versions: JSON.parse(row.versions as string),
      isFavorite: row.isFavorite === 1,
    }));

    // Cache logic: 
    // - Authenticated: Private, no-store (security)
    // - Public: Cache for 60 seconds (performance)
    const cacheHeader = isAuthenticated 
        ? "private, no-cache, no-store, must-revalidate" 
        : "public, max-age=60, s-maxage=60, stale-while-revalidate=300";

    return new Response(JSON.stringify(prompts), {
      headers: { 
        "Content-Type": "application/json",
        "Cache-Control": cacheHeader
      },
    });
  } catch (err: any) {
    return new Response(JSON.stringify({ error: err.message }), { status: 500 });
  }
};

export const onRequestPost = async (context: any) => {
  try {
    // Security Check: Only allow modifications if authenticated
    const authHeader = context.request.headers.get('Authorization');
    const clientToken = authHeader ? authHeader.replace('Bearer ', '') : '';
    
    // If SITE_PASSWORD is not set or token mismatch, deny access.
    if (!context.env.SITE_PASSWORD || clientToken !== context.env.SITE_PASSWORD) {
        return new Response(JSON.stringify({ error: "Unauthorized" }), { status: 401 });
    }

    const data: any = await context.request.json();
    if (!data || !data.id || !data.title) {
        return new Response(JSON.stringify({ error: "Missing required fields" }), { status: 400 });
    }

    // Deduplication check: Guard against rapid duplicate submissions (e.g. multiple clicks or network retries with different IDs)
    const now = Date.now();
    const recentDuplicate = await context.env.DB.prepare(
      `SELECT id FROM prompts 
       WHERE title = ? AND category = ? AND (author = ? OR (author IS NULL AND ? IS NULL)) 
       AND updatedAt > ? AND id != ?
       LIMIT 1`
    ).bind(
      data.title, 
      data.category, 
      data.author || null, 
      data.author || null, 
      (data.updatedAt || now) - 5000, 
      data.id
    ).first();

    if (recentDuplicate) {
      return new Response(JSON.stringify({ 
        success: true, 
        deduplicated: true, 
        id: recentDuplicate.id,
        message: "Duplicate submission ignored; existing prompt retained." 
      }), {
        headers: { "Content-Type": "application/json" },
      });
    }

    // Clean and deduplicate versions array
    let versionsList = Array.isArray(data.versions) ? data.versions : [];
    if (versionsList.length > 1) {
      versionsList = versionsList.filter((v: any, idx: number) => {
        if (idx === 0) return true;
        const prev = versionsList[idx - 1];
        const isDuplicate = prev && prev.content === v.content && Math.abs((v.createdAt || 0) - (prev.createdAt || 0)) < 10000;
        return !isDuplicate;
      });
    }

    // Serialize complex objects to strings for SQLite
    const tagsStr = JSON.stringify(Array.isArray(data.tags) ? data.tags : []);
    const versionsStr = JSON.stringify(versionsList);
    const isFavInt = data.isFavorite ? 1 : 0;

    await context.env.DB.prepare(
      `INSERT OR REPLACE INTO prompts 
      (id, title, description, imageUrl, category, tags, status, versions, currentVersionId, updatedAt, isFavorite, copyright, author, topic) 
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
      .bind(
        data.id,
        data.title,
        data.description,
        data.imageUrl || '',
        data.category,
        tagsStr,
        data.status,
        versionsStr,
        data.currentVersionId,
        data.updatedAt,
        isFavInt,
        data.copyright || 'None',
        data.author || null,
        data.topic || null
      )
      .run();

    return new Response(JSON.stringify({ success: true }), {
      headers: { "Content-Type": "application/json" },
    });
  } catch (err: any) {
    return new Response(JSON.stringify({ error: err.message }), { status: 500 });
  }
};