// ===============================
//  Movie Search — TVMaze API
// ===============================

const $ = (id) => document.getElementById(id);

const form = $("searchForm");
const input = $("searchInput");
const results = $("results");
const loading = $("loading");
const errorBox = $("error");
const movieDetail = $("movieDetail");
const backBtn = $("backBtn");

const detailPoster = $("detailPoster");
const detailTitle = $("detailTitle");
const detailMeta = $("detailMeta");
const detailPlot = $("detailPlot");
const detailExtra = $("detailExtra");
const detailFavBtn = $("detailFavBtn");

const toolbar = $("toolbar");
const homeBtn = $("homeBtn");
const favBtn = $("favBtn");
const favCount = $("favCount");
const genreFilter = $("genreFilter");
const ratingFilter = $("ratingFilter");
const sortFilter = $("sortFilter");
const resetFiltersBtn = $("resetFilters");

const similarSection = $("similarSection");
const similarList = $("similarList");

// ===== State =====
const POPULAR_COUNT = 16;       // how many popular shows to show on start
const FAV_KEY = "movieSearchFavorites";

let view = "popular";           // "popular" | "search" | "favorites"
let homeView = "popular";       // last non-favorites view (for the Browse tab)
let baseItems = [];             // items of the current popular / search list
let baseTitle = null;
let currentShow = null;         // show opened in details
let poolPromise = null;         // cached shows used to find similar ones

const NO_POSTER =
  "data:image/svg+xml;utf8," +
  encodeURIComponent(
    "<svg xmlns='http://www.w3.org/2000/svg' width='210' height='295'>" +
    "<rect width='100%' height='100%' fill='#1a0a10'/>" +
    "<text x='50%' y='50%' fill='#fb7185' font-family='sans-serif' font-size='18' text-anchor='middle'>No Poster</text></svg>"
  );

// ===== Helpers =====
const esc = (s) =>
  String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

function showLoading(show) {
  loading.classList.toggle("hidden", !show);
}

function showError(msg) {
  errorBox.textContent = msg;
  errorBox.classList.remove("hidden");
}

function hideError() {
  errorBox.classList.add("hidden");
}

function posterOf(show, original = false) {
  if (!show.image) return NO_POSTER;
  return original ? show.image.original || show.image.medium : show.image.medium;
}

// ===== Check if text is English only =====
function isEnglish(text) {
  // Allow only English letters, numbers, spaces and basic punctuation
  return /^[a-zA-Z0-9\s.,!?'-:]+$/.test(text);
}

// ===== Favorites (saved in localStorage) =====
function loadFavs() {
  try {
    return JSON.parse(localStorage.getItem(FAV_KEY)) || [];
  } catch {
    return [];
  }
}

let favorites = loadFavs();

function saveFavs() {
  try {
    localStorage.setItem(FAV_KEY, JSON.stringify(favorites));
  } catch {}
}

const isFav = (id) => favorites.some((s) => s.id === id);

// Keep only the fields the app uses
function slim(s) {
  const { id, name, image, premiered, status, rating, summary, genres, language, network, webChannel } = s;
  return { id, name, image, premiered, status, rating, summary, genres, language, network, webChannel };
}

function toggleFav(show) {
  if (isFav(show.id)) {
    favorites = favorites.filter((s) => s.id !== show.id);
  } else {
    favorites.unshift(slim(show));
  }
  saveFavs();
  updateFavUI();
  // Removing from the Favorites list: redraw it
  if (view === "favorites" && movieDetail.classList.contains("hidden")) renderList();
}

function updateFavUI() {
  favCount.textContent = favorites.length;

  document.querySelectorAll(".fav-btn").forEach((b) => {
    const on = isFav(Number(b.dataset.id));
    b.classList.toggle("active", on);
    b.textContent = on ? "❤" : "♡";
    b.setAttribute("aria-pressed", on);
    b.title = on ? "Remove from favorites" : "Add to favorites";
  });

  if (currentShow) {
    const on = isFav(currentShow.id);
    detailFavBtn.classList.toggle("active", on);
    detailFavBtn.textContent = on ? "❤ In favorites" : "♡ Add to favorites";
  }
}

// ===== Filters =====
function fillGenres(items) {
  const prev = genreFilter.value;
  const genres = [...new Set(items.flatMap((i) => i.show?.genres || []))].sort();
  genreFilter.innerHTML =
    `<option value="">All genres</option>` + genres.map((g) => `<option>${esc(g)}</option>`).join("");
  genreFilter.value = genres.includes(prev) ? prev : "";
}

function applyFilters(items) {
  const genre = genreFilter.value;
  const minRating = Number(ratingFilter.value);
  const sort = sortFilter.value;
  const rate = (s) => s.rating?.average || 0;

  const list = items.filter(
    ({ show }) => show && (!genre || (show.genres || []).includes(genre)) && rate(show) >= minRating
  );

  if (sort === "rating") list.sort((a, b) => rate(b.show) - rate(a.show));
  else if (sort === "year") list.sort((a, b) => (b.show.premiered || "").localeCompare(a.show.premiered || ""));
  else if (sort === "name") list.sort((a, b) => a.show.name.localeCompare(b.show.name));

  return list;
}

function clearFilters() {
  genreFilter.value = "";
  ratingFilter.value = "0";
  sortFilter.value = "default";
}

// ===== Cards =====
function createCard(show) {
  const card = document.createElement("div");
  card.className = "movie-card";

  const year = show.premiered ? show.premiered.slice(0, 4) : "—";

  card.innerHTML = `
    <img src="${posterOf(show)}" alt="${esc(show.name)}" loading="lazy">
    <div class="info">
      <h3>${esc(show.name)}</h3>
      <div class="year">${year}</div>
    </div>
  `;

  const fav = document.createElement("button");
  fav.type = "button";
  fav.className = "fav-btn";
  fav.dataset.id = show.id;
  fav.addEventListener("click", (e) => {
    e.stopPropagation(); // don't open details
    toggleFav(show);
  });
  card.appendChild(fav);

  card.addEventListener("click", () => showDetails(show));
  return card;
}

// ===== Render current list (popular / search / favorites) =====
function renderList() {
  const items = view === "favorites" ? favorites.map((show) => ({ show })) : baseItems;
  const title = view === "favorites" ? "Favorites" : baseTitle;

  fillGenres(items);
  const shown = applyFilters(items);

  results.innerHTML = "";

  if (title) {
    const h = document.createElement("h2");
    h.className = "section-title";
    h.textContent = title;
    h.style.gridColumn = "1 / -1";
    h.style.marginBottom = "10px";
    h.style.color = "#fb7185";
    h.style.fontSize = "20px";
    results.appendChild(h);
  }

  if (!shown.length && (items.length || view === "favorites")) {
    const note = document.createElement("p");
    note.className = "empty-note";
    note.textContent = items.length
      ? "Nothing matches these filters. Try resetting them."
      : "No favorites yet. Tap ♡ on any card to save it here.";
    results.appendChild(note);
  }

  shown.forEach(({ show }) => results.appendChild(createCard(show)));

  homeBtn.classList.toggle("active", view !== "favorites");
  favBtn.classList.toggle("active", view === "favorites");
  updateFavUI();
}

// ===== Load popular shows on start =====
async function loadPopular() {
  showLoading(true);
  hideError();

  try {
    const response = await fetch("https://api.tvmaze.com/shows?page=1");

    if (!response.ok) throw new Error("Failed to load");

    const data = await response.json();
    baseItems = data.slice(0, POPULAR_COUNT).map((show) => ({ show }));
    baseTitle = "Popular Movies & Shows";
    view = homeView = "popular";
    renderList();
  } catch (err) {
    showError("Failed to load popular movies.");
  } finally {
    showLoading(false);
  }
}

// ===== Search =====
async function searchMovies(query) {
  showLoading(true);
  hideError();
  closeDetails();
  results.innerHTML = "";
  clearFilters();

  try {
    const response = await fetch(
      `https://api.tvmaze.com/search/shows?q=${encodeURIComponent(query)}`
    );

    if (!response.ok) throw new Error("Server error");

    const data = await response.json();

    if (!data || data.length === 0) {
      showError(`No results found for "${query}"`);
      return;
    }

    baseItems = data;
    baseTitle = null;
    view = homeView = "search";
    renderList();
  } catch (err) {
    showError("Failed to load data. Check your internet connection.");
  } finally {
    showLoading(false);
  }
}

// ===== Details =====
function closeDetails() {
  currentShow = null;
  movieDetail.classList.add("hidden");
  results.classList.remove("hidden");
  toolbar.classList.remove("hidden");
}

function showDetails(show) {
  currentShow = show;
  results.classList.add("hidden");
  toolbar.classList.add("hidden");
  movieDetail.classList.remove("hidden");

  detailPoster.src = posterOf(show, true);
  detailTitle.textContent = show.name;

  const year = show.premiered ? show.premiered.slice(0, 4) : "—";
  const status = show.status || "—";
  const rating = show.rating?.average ? show.rating.average : "—";

  detailMeta.innerHTML = `
    ${esc(year)} · ${esc(status)}<br>
    ⭐ ${esc(rating)} / 10
  `;

  let plot = show.summary
    ? show.summary.replace(/<[^>]*>/g, "")
    : "No description available";
  detailPlot.textContent = plot;

  const genres = show.genres?.length > 0 ? show.genres.join(", ") : "—";
  const language = show.language || "—";
  const network = show.network
    ? show.network.name
    : show.webChannel
    ? show.webChannel.name
    : "—";

  detailExtra.innerHTML = `
    <p><span>Genres:</span> ${esc(genres)}</p>
    <p><span>Language:</span> ${esc(language)}</p>
    <p><span>Network:</span> ${esc(network)}</p>
  `;

  updateFavUI();
  window.scrollTo({ top: 0, behavior: "smooth" });
  loadSimilar(show);
}

// ===== Similar shows =====
// TVMaze has no "similar" endpoint, so we compare genres against a cached pool of shows.
function getPool() {
  if (!poolPromise) {
    poolPromise = Promise.all(
      [0, 1].map((p) =>
        fetch(`https://api.tvmaze.com/shows?page=${p}`).then((r) => {
          if (!r.ok) throw new Error("Failed to load");
          return r.json();
        })
      )
    )
      .then((pages) => pages.flat())
      .catch((err) => {
        poolPromise = null; // allow retry next time
        throw err;
      });
  }
  return poolPromise;
}

function similarity(a, b) {
  const ga = a.genres || [];
  const gb = b.genres || [];
  const shared = ga.filter((g) => gb.includes(g)).length;
  if (!shared) return 0;

  let score = (shared / new Set([...ga, ...gb]).size) * 10; // genre overlap
  if (a.language && a.language === b.language) score += 1;  // same language
  score += (b.rating?.average || 0) / 10;                   // better rated wins ties
  return score;
}

async function loadSimilar(show) {
  similarSection.classList.remove("hidden");
  similarList.innerHTML = `<p class="similar-note">Loading similar shows...</p>`;

  try {
    const pool = await getPool();
    if (currentShow?.id !== show.id) return; // user already opened another show

    const similar = pool
      .filter((s) => s.id !== show.id && s.image)
      .map((s) => ({ s, score: similarity(show, s) }))
      .filter((x) => x.score > 0)
      .sort((a, b) => b.score - a.score)
      .slice(0, 8)
      .map((x) => x.s);

    similarList.innerHTML = "";

    if (!similar.length) {
      similarList.innerHTML = `<p class="similar-note">No similar shows found.</p>`;
      return;
    }

    similar.forEach((s) => similarList.appendChild(createCard(s)));
    updateFavUI();
  } catch (err) {
    if (currentShow?.id === show.id) {
      similarList.innerHTML = `<p class="similar-note">Couldn't load similar shows.</p>`;
    }
  }
}

// ===== Events =====
form.addEventListener("submit", (e) => {
  e.preventDefault();
  const query = input.value.trim();

  if (!query) {
    showError("Please enter a movie or series title");
    return;
  }

  // Block non-English input
  if (!isEnglish(query)) {
    showError("Please use English only");
    return;
  }

  searchMovies(query);
});

backBtn.addEventListener("click", () => {
  closeDetails();
  if (view === "favorites") renderList(); // reflect changes made in details
});

homeBtn.addEventListener("click", () => {
  hideError();
  closeDetails();
  view = homeView;
  clearFilters();
  renderList();
});

favBtn.addEventListener("click", () => {
  hideError();
  closeDetails();
  view = "favorites";
  clearFilters();
  renderList();
});

[genreFilter, ratingFilter, sortFilter].forEach((el) => el.addEventListener("change", renderList));

resetFiltersBtn.addEventListener("click", () => {
  clearFilters();
  renderList();
});

detailFavBtn.addEventListener("click", () => {
  if (currentShow) toggleFav(currentShow);
});

// ===== Start =====
loadPopular();
