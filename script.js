
/* ==========================================
   VORTEX ANIMES
   APPWRITE BACKEND - script.js
========================================== */

// APPWRITE CONFIGURATION
const APPWRITE_ENDPOINT = "https://sgp.cloud.appwrite.io/v1";
const APPWRITE_PROJECT_ID = "6b253895000a21b20040";

const DATABASE_ID = "6b2539880017d44892d7";

const ANIME_TABLE_ID = "6b2539be000a0e4f0bae";
const SEASONS_TABLE_ID = "6b253fd00008320bcb6d";
const EPISODES_TABLE_ID = "6b25412c00250d0f5ed8";

// ADMIN USER ID
const ADMIN_USER_ID = "6b254a64002c885ffc5d";

// ==========================================
// COMMON API FUNCTION
// ==========================================

async function appwriteRequest(path, method = "GET", body = null) {
    const headers = {
        "Content-Type": "application/json",
        "X-Appwrite-Project": APPWRITE_PROJECT_ID
    };

    const options = {
        method,
        headers,
        credentials: "include"
    };

    if (body !== null) {
        options.body = JSON.stringify(body);
    }

    const response = await fetch(
        APPWRITE_ENDPOINT + path,
        options
    );

    const text = await response.text();

    let result = {};

    try {
        result = text ? JSON.parse(text) : {};
    } catch {
        result = { message: text };
    }

    if (!response.ok) {
        throw new Error(
            result.message ||
            result.type ||
            "Appwrite request failed: " + response.status
        );
    }

    return result;
}

// ==========================================
// DATABASE ROUTES
// ==========================================

function tablePath(tableId) {
    return "/tablesdb/" +
        encodeURIComponent(DATABASE_ID) +
        "/tables/" +
        encodeURIComponent(tableId) +
        "/rows";
}

function makeEqualQuery(field, value) {
    return "equal(" +
        JSON.stringify(field) +
        "," +
        JSON.stringify([String(value)]) +
        ")";
}

// ==========================================
// LIST ROWS - CORRECT GET METHOD
// ==========================================

async function listRows(tableId, queries = []) {
    const params = new URLSearchParams();

    queries.forEach(query => {
        params.append("queries[]", query);
    });

    const queryString = params.toString();

    const path = tablePath(tableId) +
        (queryString ? "?" + queryString : "");

    const result = await appwriteRequest(path, "GET");

    return result.rows || [];
}

// ==========================================
// CREATE ROW
// ==========================================

async function createRow(tableId, data) {
    return appwriteRequest(
        tablePath(tableId),
        "POST",
        {
            rowId: "unique()",
            data
        }
    );
}

// ==========================================
// UPDATE ROW
// ==========================================

async function updateRow(tableId, rowId, data) {
    return appwriteRequest(
        tablePath(tableId) + "/" + encodeURIComponent(rowId),
        "PATCH",
        { data }
    );
}

// ==========================================
// DELETE ROW
// ==========================================

async function deleteRow(tableId, rowId) {
    return appwriteRequest(
        tablePath(tableId) + "/" + encodeURIComponent(rowId),
        "DELETE"
    );
}

// ==========================================
// ADMIN AUTHENTICATION
// ==========================================

async function adminLogin(email, password) {
    if (!email || !password) {
        throw new Error("Email and password required.");
    }

    await appwriteRequest(
        "/account/sessions/email",
        "POST",
        {
            email,
            password
        }
    );

    const user = await appwriteRequest("/account");

    if (user.$id !== ADMIN_USER_ID) {
        await appwriteRequest(
            "/account/sessions/current",
            "DELETE"
        );

        throw new Error("This account is not authorized as admin.");
    }

    return true;
}

// ==========================================
// CHECK ADMIN SESSION
// ==========================================

async function checkAdminSession() {
    try {
        const user = await appwriteRequest("/account");

        return user.$id === ADMIN_USER_ID;
    } catch (error) {
        return false;
    }
}

// ==========================================
// REQUIRE ADMIN
// ==========================================

async function requireAdmin() {
    const active = await checkAdminSession();

    if (!active) {
        throw new Error("Admin login required.");
    }
}

// ==========================================
// ADMIN LOGOUT
// ==========================================

async function adminLogout() {
    try {
        await appwriteRequest(
            "/account/sessions/current",
            "DELETE"
        );

        return true;
    } catch (error) {
        if (error.message.toLowerCase().includes("session")) {
            return true;
        }

        throw error;
    }
}

// ==========================================
// ANIME FUNCTIONS
// ==========================================

async function getAnimeList() {
    return await listRows(ANIME_TABLE_ID);
}

async function addAnime(data) {
    await requireAdmin();

    return await createRow(ANIME_TABLE_ID, {
        title: data.title,
        genre: data.genre,
        released_year: Number(data.released_year),
        image_url: data.image_url || "",
        synopsis: data.synopsis
    });
}

async function updateAnime(id, data) {
    await requireAdmin();

    return await updateRow(ANIME_TABLE_ID, id, {
        title: data.title,
        genre: data.genre,
        released_year: Number(data.released_year),
        image_url: data.image_url || "",
        synopsis: data.synopsis
    });
}

async function deleteAnime(id) {
    await requireAdmin();

    // Delete child episodes and seasons first.
    const seasons = await getSeasons(id);

    for (const season of seasons) {
        const episodes = await getEpisodes(season.$id);

        for (const episode of episodes) {
            await deleteRow(EPISODES_TABLE_ID, episode.$id);
        }

        await deleteRow(SEASONS_TABLE_ID, season.$id);
    }

    return await deleteRow(ANIME_TABLE_ID, id);
}

// ==========================================
// SEASON FUNCTIONS
// ==========================================

async function getSeasons(animeId = null) {
    const queries = [];

    if (animeId) {
        queries.push(makeEqualQuery("anime_id", animeId));
    }

    return await listRows(SEASONS_TABLE_ID, queries);
}

async function addSeason(data) {
    await requireAdmin();

    return await createRow(SEASONS_TABLE_ID, {
        anime_id: data.anime_id,
        season_number: Number(data.season_number),
        episode_count: Number(data.episode_count),
        quality_480p: data.quality_480p || "",
        quality_720p: data.quality_720p || "",
        quality_1080p: data.quality_1080p || ""
    });
}

async function updateSeason(id, data) {
    await requireAdmin();

    return await updateRow(SEASONS_TABLE_ID, id, {
        anime_id: data.anime_id,
        season_number: Number(data.season_number),
        episode_count: Number(data.episode_count),
        quality_480p: data.quality_480p || "",
        quality_720p: data.quality_720p || "",
        quality_1080p: data.quality_1080p || ""
    });
}

async function deleteSeason(id) {
    await requireAdmin();

    const episodes = await getEpisodes(id);

    for (const episode of episodes) {
        await deleteRow(EPISODES_TABLE_ID, episode.$id);
    }

    return await deleteRow(SEASONS_TABLE_ID, id);
}

// ==========================================
// EPISODE FUNCTIONS
// ==========================================

async function getEpisodes(seasonId = null) {
    const queries = [];

    if (seasonId) {
        queries.push(makeEqualQuery("season_id", seasonId));
    }

    return await listRows(EPISODES_TABLE_ID, queries);
}

async function addEpisode(data) {
    await requireAdmin();

    return await createRow(EPISODES_TABLE_ID, {
        anime_id: data.anime_id,
        season_id: data.season_id,
        episode_number: Number(data.episode_number),
        episode_title: data.episode_title,
        thumbnail_url: data.thumbnail_url || "",
        quality_480p: data.quality_480p || "",
        quality_720p: data.quality_720p || "",
        quality_1080p: data.quality_1080p || ""
    });
}

async function updateEpisode(id, data) {
    await requireAdmin();

    return await updateRow(EPISODES_TABLE_ID, id, {
        anime_id: data.anime_id,
        season_id: data.season_id,
        episode_number: Number(data.episode_number),
        episode_title: data.episode_title,
        thumbnail_url: data.thumbnail_url || "",
        quality_480p: data.quality_480p || "",
        quality_720p: data.quality_720p || "",
        quality_1080p: data.quality_1080p || ""
    });
}

async function deleteEpisode(id) {
    await requireAdmin();

    return await deleteRow(EPISODES_TABLE_ID, id);
}

// ==========================================
// EXPORT FUNCTIONS TO WINDOW
// ==========================================

window.adminLogin = adminLogin;
window.adminLogout = adminLogout;
window.checkAdminSession = checkAdminSession;

window.getAnimeList = getAnimeList;
window.addAnime = addAnime;
window.updateAnime = updateAnime;
window.deleteAnime = deleteAnime;

window.getSeasons = getSeasons;
window.addSeason = addSeason;
window.updateSeason = updateSeason;
window.deleteSeason = deleteSeason;

window.getEpisodes = getEpisodes;
window.addEpisode = addEpisode;
window.updateEpisode = updateEpisode;
window.deleteEpisode = deleteEpisode;

// ==========================================
// BACKEND READY
// ==========================================

console.log("VORTEX ANIMES Appwrite backend loaded.");
