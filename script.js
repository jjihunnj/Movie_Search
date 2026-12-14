// ===============================
//  Movie Search — TVMaze API
// ===============================

const form = document.getElementById("searchForm");
const input = document.getElementById("searchInput");
const results = document.getElementById("results");
const loading = document.getElementById("loading");
const errorBox = document.getElementById("error");
const movieDetail = document.getElementById("movieDetail");
const backBtn = document.getElementById("backBtn");

const detailPoster = document.getElementById("detailPoster");
const detailTitle = document.getElementById("detailTitle");
const detailMeta = document.getElementById("detailMeta");
const detailPlot = document.getElementById("detailPlot");
const detailExtra = document.getElementById("detailExtra");

// ===== Check if text is English only =====
function isEnglish(text) {
  // Allow only English letters, numbers, spaces and basic punctuation
  return /^[a-zA-Z0-9\s.,!?'-:]+$/.test(text);
}

// ===== Load popular shows on start =====
async function loadPopular() {
  showLoading(true);
  hideError();

  try {
    const response = await fetch("https://api.tvmaze.com/shows?page=1");
    
    if (!response.ok) throw new Error("Failed to load");

    const data = await response.json();
    const popular = data.slice(0, 16).map(show => ({ show }));
    showResults(popular, true);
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
  results.innerHTML = "";
  results.classList.remove("hidden");
  movieDetail.classList.add("hidden");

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

    showResults(data, false);
  } catch (err) {
    showError("Failed to load data. Check your internet connection.");
  } finally {
    showLoading(false);
  }
}

// ===== Show cards =====
function showResults(items, isPopular = false) {
  results.innerHTML = "";

  if (isPopular) {
    const title = document.createElement("h2");
    title.className = "section-title";
    title.textContent = "Popular Movies & Shows";
    title.style.gridColumn = "1 / -1";
    title.style.marginBottom = "10px";
    title.style.color = "#fb7185";
    title.style.fontSize = "20px";
    results.appendChild(title);
  }

  items.forEach(item => {
    const show = item.show;
    if (!show) return;

    const card = document.createElement("div");
    card.className = "movie-card";

    const poster = show.image
      ? show.image.medium
      : "https://via.placeholder.com/210x295/1a0a10/fb7185?text=No+Poster";

    const year = show.premiered ? show.premiered.slice(0, 4) : "—";

    card.innerHTML = `
      <img src="${poster}" alt="${show.name}" loading="lazy">
      <div class="info">
        <h3>${show.name}</h3>
        <div class="year">${year}</div>
      </div>
    `;

    card.addEventListener("click", () => showDetails(show));
    results.appendChild(card);
  });
}

// ===== Details =====
function showDetails(show) {
  results.classList.add("hidden");
  movieDetail.classList.remove("hidden");

  const poster = show.image
    ? show.image.original || show.image.medium
    : "https://via.placeholder.com/300x450/1a0a10/fb7185?text=No+Poster";

  detailPoster.src = poster;
  detailTitle.textContent = show.name;

  const year = show.premiered ? show.premiered.slice(0, 4) : "—";
  const status = show.status || "—";
  const rating = show.rating?.average ? show.rating.average : "—";

  detailMeta.innerHTML = `
    ${year} · ${status}<br>
    ⭐ ${rating} / 10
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
    <p><span>Genres:</span> ${genres}</p>
    <p><span>Language:</span> ${language}</p>
    <p><span>Network:</span> ${network}</p>
  `;
}

// ===== Helpers =====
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
  movieDetail.classList.add("hidden");
  results.classList.remove("hidden");
});

// ===== Start =====
loadPopular();
