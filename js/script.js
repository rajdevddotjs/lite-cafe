"use strict";

// Small-screen navigation
const toggle = document.querySelector(".nav-toggle");
const navigation = document.querySelector("#navigation");

function setNav(open) {
  navigation.classList.toggle("open", open);
  toggle.setAttribute("aria-expanded", String(open));
  toggle.setAttribute("aria-label", open ? "Close navigation" : "Open navigation");
}

toggle.addEventListener("click", (event) => {
  const opening = toggle.getAttribute("aria-expanded") !== "true";
  setNav(opening);
  // On keyboard activation, move into the links that precede the toggle.
  if (opening && event.detail === 0) navigation.querySelector("a").focus();
});

document.addEventListener("click", (event) => {
  if (!toggle.contains(event.target)) setNav(false);
});
document.addEventListener("focusin", (event) => {
  if (!navigation.contains(event.target) && !toggle.contains(event.target)) setNav(false);
});
document.addEventListener("keydown", (event) => {
  if (event.key === "Escape" && navigation.classList.contains("open")) {
    setNav(false);
    toggle.focus();
  }
});
window.matchMedia("(max-width: 47.5rem)").addEventListener("change", () => setNav(false));
document.documentElement.classList.add("js");

// Filter the dishes already in the page. The home page has no filters.
const dishes = [...document.querySelectorAll(".dish")];
const filters = document.querySelectorAll("[data-filter]");

filters.forEach((filter) => {
  filter.addEventListener("click", () => {
    const chosen = filter.dataset.filter;
    filters.forEach((button) => button.setAttribute("aria-pressed", String(button === filter)));
    dishes.forEach((dish) => {
      dish.hidden = chosen !== "All" && dish.dataset.category !== chosen;
    });
    const count = dishes.filter((dish) => !dish.hidden).length;
    document.querySelector("#result-count").textContent = count + " items shown";
  });
});

// Native dialogs keep focus inside the open panel and support Escape.
function createDialog(className, content) {
  const dialog = document.createElement("dialog");
  dialog.className = className;
  dialog.setAttribute("aria-labelledby", className + "-title");
  dialog.innerHTML = `
    <button class="dialog-close" type="button" aria-label="Close">
      <svg aria-hidden="true" class="icon" viewBox="0 0 24 24"><path d="M5 5l14 14M5 19 19 5"/></svg>
    </button>
    ${content}
  `;
  dialog.querySelector(".dialog-close").addEventListener("click", () => dialog.close());
  dialog.addEventListener("click", (event) => {
    if (event.target !== dialog) return;
    const rect = dialog.getBoundingClientRect();
    if (event.clientX < rect.left || event.clientX > rect.right ||
        event.clientY < rect.top || event.clientY > rect.bottom) dialog.close();
  });
  document.body.append(dialog);
  return dialog;
}

// The gallery and menu share a large photo viewer.
const gallery = [...document.querySelectorAll(".gallery-item")];
const photos = gallery.length ? gallery : dishes;

if (photos.length) {
  const viewer = createDialog("viewer", `
    <img alt="">
    <div class="viewer-info" aria-live="polite">
      <h2 id="viewer-title"></h2>
      ${gallery.length ? `
        <div class="viewer-controls">
          <button class="text-link prev" type="button">Previous</button>
          <span class="position"></span>
          <button class="text-link next" type="button">Next</button>
        </div>` : `
        <span class="price"></span>
        <p class="viewer-description"></p>
        <p class="viewer-pairing"></p>`}
    </div>
  `);

  let current = 0;

  function showPhoto(index) {
    current = (index + photos.length) % photos.length;
    const item = photos[current];
    const source = item.querySelector("img");
    const photo = viewer.querySelector("img");
    photo.src = source.src;
    photo.alt = source.alt;
    viewer.scrollTop = 0;

    if (gallery.length) {
      viewer.querySelector("h2").textContent = item.dataset.caption;
      viewer.querySelector(".position").textContent = (current + 1) + " / " + photos.length;
    } else {
      viewer.querySelector("h2").textContent = item.querySelector(".dish-title span").textContent;
      viewer.querySelector(".price").textContent = item.querySelector(".price").textContent;
      viewer.querySelector(".viewer-description").textContent = item.querySelector(".dish-description").textContent;
      viewer.querySelector(".viewer-pairing").textContent = "Pairs well with " + item.dataset.pairing;
    }
  }

  photos.forEach((item, index) => {
    item.addEventListener("click", () => {
      showPhoto(index);
      viewer.showModal();
    });
  });

  if (gallery.length) {
    viewer.querySelector(".prev").addEventListener("click", () => showPhoto(current - 1));
    viewer.querySelector(".next").addEventListener("click", () => showPhoto(current + 1));
    viewer.addEventListener("keydown", (event) => {
      if (event.key === "ArrowLeft") showPhoto(current - 1);
      if (event.key === "ArrowRight") showPhoto(current + 1);
    });

    let startX, startY;
    const photo = viewer.querySelector("img");
    photo.addEventListener("touchstart", (event) => {
      startX = event.touches[0].clientX;
      startY = event.touches[0].clientY;
    }, { passive: true });
    photo.addEventListener("touchend", (event) => {
      const x = event.changedTouches[0].clientX - startX;
      const y = event.changedTouches[0].clientY - startY;
      if (Math.abs(x) > 50 && Math.abs(x) > Math.abs(y)) showPhoto(current + (x > 0 ? -1 : 1));
    });
  }
}

// Booking preview only. No customer data, storage, or network requests.
const booking = createDialog("booking", `
  <p class="eyebrow">Lite Cafe</p>
  <h2 id="booking-title">Book a table</h2>
  <p class="note">Demo only. No reservation will be sent or saved.</p>
  <form method="dialog">
    <label>Guests
      <select name="guests"></select>
    </label>
    <label>Date
      <input type="date" name="date" required>
    </label>
    <label>Time in Guwahati
      <select name="time" required></select>
    </label>
    <p class="error" role="alert" hidden></p>
    <button class="button button-dark" type="submit">Preview booking</button>
  </form>
  <div class="preview" hidden>
    <p class="booking-summary" role="status"></p>
    <button type="button" class="button button-dark done">Done</button>
    <button type="button" class="button button-outline edit">Edit details</button>
  </div>
`);

const form = booking.querySelector("form");
const { guests, date, time } = form.elements;
const errorMessage = form.querySelector(".error");
const preview = booking.querySelector(".preview");

for (let n = 1; n <= 8; n++) {
  guests.add(new Option(n + (n === 1 ? " guest" : " guests"), n));
}

// Convert the current instant to the cafe's local calendar and clock.
function cafeNow() {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Kolkata", year: "numeric", month: "2-digit", day: "2-digit",
    hour: "2-digit", minute: "2-digit", hourCycle: "h23"
  }).formatToParts(new Date());
  const part = (key) => parts.find((p) => p.type === key).value;
  return {
    today: [part("year"), part("month"), part("day")].join("-"),
    minutes: Number(part("hour")) * 60 + Number(part("minute"))
  };
}

function refreshTimes() {
  const { today, minutes } = cafeNow();
  date.min = today;
  const previous = time.value;
  time.replaceChildren();

  // Half-hour seatings from 8 am until an hour before closing.
  for (let slot = 8 * 60; slot <= 20 * 60; slot += 30) {
    if (date.value === today && slot <= minutes) continue;
    const hour = Math.floor(slot / 60);
    const label = (hour % 12 || 12) + (slot % 60 ? ":30" : ":00") + (hour < 12 ? " am" : " pm");
    time.add(new Option(label, slot));
  }
  if ([...time.options].some((option) => option.value === previous)) time.value = previous;
  const full = time.options.length === 0;
  time.disabled = full;
  form.querySelector("button").disabled = full;
  errorMessage.hidden = !full;
  errorMessage.textContent = full ? "No times left today. Please choose a later date." : "";
}

function showBookingPreview(visible) {
  booking.querySelector("h2").textContent = visible ? "Your visit" : "Book a table";
  form.hidden = visible;
  preview.hidden = !visible;
}

document.querySelectorAll("[data-book]").forEach((button) => {
  button.setAttribute("aria-haspopup", "dialog");
  button.addEventListener("click", () => {
    const tomorrow = new Date(cafeNow().today + "T00:00:00Z");
    tomorrow.setUTCDate(tomorrow.getUTCDate() + 1);
    date.value = tomorrow.toISOString().slice(0, 10);
    guests.value = "2";
    showBookingPreview(false);
    refreshTimes();
    time.value = "600";
    booking.showModal();
  });
});

date.addEventListener("change", refreshTimes);
form.addEventListener("submit", (event) => {
  event.preventDefault();
  const { today, minutes } = cafeNow();
  if (date.value < today || (date.value === today && Number(time.value) <= minutes)) {
    refreshTimes();
    errorMessage.hidden = false;
    errorMessage.textContent = "That time has passed. Please choose another date or time.";
    return;
  }

  const day = new Date(date.value + "T00:00:00Z").toLocaleDateString("en-IN", {
    weekday: "long", day: "numeric", month: "long", year: "numeric", timeZone: "UTC"
  });
  const party = guests.selectedOptions[0].textContent;
  const when = time.selectedOptions[0].textContent;
  preview.querySelector(".booking-summary").textContent = `${party} on ${day} at ${when} in Guwahati.`;
  showBookingPreview(true);
  preview.querySelector(".done").focus();
});

preview.querySelector(".done").addEventListener("click", () => booking.close());
preview.querySelector(".edit").addEventListener("click", () => {
  showBookingPreview(false);
  refreshTimes();
  guests.focus();
});

/*
  From Uiverse.io by adamgiebl - https://uiverse.io/adamgiebl/smart-moth-68
  MIT License, Copyright (c) adamgiebl (Adam Giebl)
*/
// Contact demo only. Keep the form data on this page.
const messageForm = document.querySelector(".message-form");

if (messageForm) {
  const message = messageForm.querySelector("textarea");
  const status = messageForm.querySelector('[role="status"]');

  messageForm.addEventListener("input", () => {
    message.setCustomValidity("");
    status.textContent = "";
  });

  messageForm.addEventListener("submit", (event) => {
    event.preventDefault();
    if (!message.value.trim()) {
      message.setCustomValidity("Please enter a message.");
      message.reportValidity();
      return;
    }

    messageForm.reset();
    status.textContent = "Demo complete. No message was sent.";
  });
}
