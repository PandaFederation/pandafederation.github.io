/* Free VIN Decoder & NHTSA Safety Recall Lookup — Panda Federation
   Client-side ISO 3779 / 49 CFR 565 VIN decoding + official NHTSA recall snapshot (recalls-data.json). */
(function () {
  "use strict";

  const PAGE = 25;

  // ---- VIN decoding -------------------------------------------------------
  const TRANSLIT = {
    A: 1, B: 2, C: 3, D: 4, E: 5, F: 6, G: 7, H: 8,
    J: 1, K: 2, L: 3, M: 4, N: 5, P: 7, R: 9,
    S: 2, T: 3, U: 4, V: 5, W: 6, X: 7, Y: 8, Z: 9,
  };
  const WEIGHTS = [8, 7, 6, 5, 4, 3, 2, 10, 0, 9, 8, 7, 6, 5, 4, 3, 2];
  const YEAR_CODES = "ABCDEFGHJKLMNPRSTVWXY123456789";

  // Region / country by the first one or two VIN characters (ISO 3780 WMI allocation).
  const COUNTRY_1 = {
    A: "South Africa", B: "Africa (other)", C: "Africa (other)", D: "Africa (other)", E: "Africa (other)",
    F: "Africa (other)", G: "Africa (other)", H: "Africa (other)",
    J: "Japan", K: "South Korea (or Asia)", L: "China", M: "Asia (India, Indonesia, Thailand or other)",
    N: "Asia (India, Indonesia, Thailand or other)", P: "Asia (other)", R: "Asia (other)",
    S: "United Kingdom", T: "Europe (Switzerland, Czechia, Hungary, Portugal or other)",
    U: "Europe (other)", V: "Europe (France, Spain, Serbia, Croatia, Estonia or other)",
    W: "Germany", X: "Europe (Russia, Netherlands, Luxembourg or other)", Y: "Europe (Sweden, Finland, Belgium, Norway or other)",
    Z: "Italy",
    1: "United States", 2: "Canada", 3: "Mexico", 4: "United States", 5: "United States",
    6: "Australia", 7: "New Zealand", 8: "South America (Argentina, Chile, Ecuador, Peru, Venezuela or other)",
    9: "Brazil",
  };
  const COUNTRY_2 = {
    AA: "South Africa", AB: "South Africa", AC: "South Africa", AD: "South Africa", AE: "South Africa", AF: "South Africa", AG: "South Africa", AH: "South Africa",
    JA: "Japan", "J0": "Japan",
    KA: "South Korea", KB: "South Korea", KC: "South Korea", KD: "South Korea", KE: "South Korea",
    KF: "Israel", KG: "Israel", KH: "Israel", KL: "South Korea", KM: "South Korea", KN: "South Korea", KP: "South Korea", KR: "South Korea",
    MA: "India", MB: "India", MC: "India", MD: "India", ME: "India",
    MF: "Indonesia", MG: "Indonesia", MH: "Indonesia", MI: "Indonesia", MJ: "Indonesia",
    ML: "Thailand",
    MR: "Malaysia",
    NF: "Pakistan",
    NL: "Turkey", NM: "Turkey", NN: "Turkey", NP: "Turkey", NR: "Turkey",
    PA: "Philippines", PB: "Philippines", PC: "Philippines", PD: "Philippines", PE: "Philippines",
    PL: "Malaysia",
    RF: "Taiwan", RG: "Taiwan", RH: "Taiwan", RI: "Taiwan", RJ: "Taiwan", RK: "Taiwan", RL: "Taiwan", RM: "Taiwan",
    SL: "United Kingdom", SM: "United Kingdom", SN: "Germany",
    SU: "Poland",
    TA: "Switzerland", TB: "Switzerland", TC: "Switzerland", TD: "Switzerland", TE: "Switzerland", TF: "Switzerland", TG: "Switzerland", TH: "Switzerland",
    TJ: "Czechia", TK: "Czechia", TL: "Czechia", TM: "Czechia", TN: "Czechia", TP: "Czechia",
    TR: "Hungary", TS: "Hungary", TT: "Hungary", TU: "Hungary", TV: "Hungary",
    TW: "Portugal",
    UH: "Denmark", UJ: "Denmark", UK: "Denmark", UL: "Denmark", UM: "Denmark",
    UN: "Ireland", UP: "Ireland", UR: "Ireland", US: "Ireland", UT: "Ireland",
    UU: "Romania", UV: "Romania", UW: "Romania", UX: "Romania", UY: "Romania", UZ: "Romania",
    VA: "Austria", VB: "Austria", VC: "Austria", VD: "Austria", VE: "Austria",
    VF: "France", VG: "France", VH: "France", VI: "France", VJ: "France", VK: "France", VL: "France", VM: "France", VN: "France", VO: "France", VP: "France", VQ: "France", VR: "France",
    VS: "Spain", VT: "Spain", VU: "Spain", VV: "Spain", VW: "Spain",
    XL: "Netherlands", XM: "Netherlands", XN: "Netherlands", XO: "Netherlands", XP: "Netherlands", XR: "Netherlands",
    XS: "Russia", XT: "Russia", XU: "Russia", XV: "Russia", XW: "Russia",
    YA: "Belgium", YB: "Belgium", YC: "Belgium", YD: "Belgium", YE: "Belgium",
    YF: "Finland", YG: "Finland", YH: "Finland", YI: "Finland", YJ: "Finland", YK: "Finland",
    YS: "Sweden", YT: "Sweden", YU: "Sweden", YV: "Sweden", YW: "Sweden",
    ZA: "Italy", ZB: "Italy", ZC: "Italy", ZD: "Italy", ZE: "Italy", ZF: "Italy", ZG: "Italy", ZH: "Italy", ZI: "Italy", ZJ: "Italy", ZK: "Italy", ZL: "Italy", ZM: "Italy", ZN: "Italy", ZO: "Italy", ZP: "Italy", ZQ: "Italy", ZR: "Italy",
    "6F": "Australia", "6G": "Australia", "6H": "Australia", "6J": "Australia", "6K": "Australia", "6L": "Australia", "6M": "Australia", "6N": "Australia", "6O": "Australia", "6P": "Australia", "6Q": "Australia", "6R": "Australia", "6S": "Australia", "6T": "Australia", "6U": "Australia", "6V": "Australia", "6W": "Australia",
    "8A": "Argentina", "8B": "Argentina", "8C": "Argentina", "8D": "Argentina", "8E": "Argentina",
    "8X": "Venezuela", "8Y": "Venezuela", "8Z": "Venezuela",
    "9B": "Brazil", "9C": "Brazil", "9D": "Brazil", "9E": "Brazil",
    "93": "Brazil", "94": "Brazil", "95": "Brazil", "96": "Brazil", "97": "Brazil", "98": "Brazil", "99": "Brazil",
    "9F": "Colombia", "9G": "Colombia", "9H": "Colombia", "9I": "Colombia", "9J": "Colombia",
  };

  // WMI (positions 1-3) -> manufacturer. Real assignments for major automakers; unknown WMIs fall back to country only.
  const WMI = {
    // United States / North America
    "1FA": "Ford", "1FB": "Ford", "1FC": "Ford", "1FD": "Ford", "1FM": "Ford", "1FT": "Ford", "1ZV": "Ford", "2FA": "Ford (Canada)", "2FM": "Ford (Canada)", "2FT": "Ford (Canada)", "3FA": "Ford (Mexico)", "3FE": "Ford (Mexico)", "3FM": "Ford (Mexico)",
    "1G1": "Chevrolet", "1GA": "Chevrolet", "1GB": "Chevrolet", "1GC": "Chevrolet", "1GN": "Chevrolet", "2G1": "Chevrolet (Canada)", "3GC": "Chevrolet (Mexico)", "3GN": "Chevrolet (Mexico)", "3G1": "Chevrolet (Mexico)",
    "1GT": "GMC", "1GD": "GMC", "1GK": "GMC", "1GJ": "GMC", "2GT": "GMC (Canada)", "3GT": "GMC (Mexico)",
    "1G4": "Buick", "2G4": "Buick (Canada)", "3G4": "Buick (Mexico)", "1G6": "Cadillac", "1GY": "Cadillac", "3GY": "Cadillac (Mexico)",
    "1G2": "Pontiac", "1G3": "Oldsmobile", "1G5": "GMC", "5GA": "Buick", "5GR": "Hummer", "5GT": "Hummer", "1GG": "Isuzu (GM)",
    "1C3": "Chrysler", "2C3": "Chrysler (Canada)", "3C3": "Chrysler (Mexico)", "1C4": "Chrysler / Jeep", "2C4": "Chrysler (Canada)", "3C4": "Chrysler / Dodge (Mexico)", "3C6": "RAM (Mexico)", "1C6": "RAM", "3C7": "RAM (Mexico)", "1B3": "Dodge", "1B4": "Dodge", "1B7": "Dodge", "1D3": "Dodge", "1D7": "Dodge", "2B3": "Dodge (Canada)", "2B7": "Dodge (Canada)", "3D3": "Dodge (Mexico)", "3D7": "Dodge (Mexico)", "1J4": "Jeep", "1J8": "Jeep", "1J7": "Jeep",
    "1HG": "Honda", "2HG": "Honda (Canada)", "2HK": "Honda (Canada)", "5FN": "Honda (USA)", "5J6": "Honda (USA)", "5KB": "Honda (USA)", "19X": "Honda (USA)", "7FA": "Honda (USA)", "JHM": "Honda (Japan)", "SHH": "Honda (UK)", "3HG": "Honda (Mexico)", "3CZ": "Honda (Mexico)", "MRH": "Honda (Thailand)",
    "19U": "Acura (USA)", "JH4": "Acura (Japan)", "2HN": "Acura (Canada)", "5J8": "Acura (USA)", "5FR": "Acura (USA)",
    "1N4": "Nissan", "1N6": "Nissan", "3N1": "Nissan (Mexico)", "3N6": "Nissan (Mexico)", "5N1": "Nissan (USA)", "JN1": "Nissan (Japan)", "JN8": "Nissan (Japan)", "JN6": "Nissan (Japan)", "JN3": "Nissan (Japan)",
    "JNK": "Infiniti (Japan)", "5N3": "Infiniti (USA)", "3PC": "Infiniti (Mexico)",
    "JT2": "Toyota (Japan)", "JTD": "Toyota (Japan)", "JTE": "Toyota (Japan)", "JTM": "Toyota (Japan)", "JTN": "Toyota (Japan)", "JTK": "Toyota (Japan)", "JTL": "Toyota (Japan)", "JTB": "Toyota (Japan)", "JT3": "Toyota (Japan)", "JT4": "Toyota (Japan)", "JT6": "Lexus (Japan)",
    "1NX": "Toyota (NUMMI, USA)", "2T1": "Toyota (Canada)", "2T2": "Lexus (Canada)", "2T3": "Toyota (Canada)", "3TM": "Toyota (Mexico)", "3TY": "Toyota (Mexico)", "3MY": "Toyota (Mexico)",
    "4T1": "Toyota (USA)", "4T3": "Toyota (USA)", "4T4": "Toyota (USA)", "5TB": "Toyota (USA)", "5TD": "Toyota (USA)", "5TE": "Toyota (USA)", "5TF": "Toyota (USA)", "5YF": "Toyota (USA)", "5Y2": "Pontiac (NUMMI)",
    "JTJ": "Lexus (Japan)", "JTH": "Lexus (Japan)", "2T2": "Lexus (Canada)", "58A": "Lexus (USA)",
    "JM1": "Mazda (Japan)", "JM3": "Mazda (Japan)", "1YV": "Mazda (USA)", "3MZ": "Mazda (Mexico)", "4F2": "Mazda (USA)", "4F4": "Mazda (USA)",
    "JA3": "Mitsubishi (Japan)", "JA4": "Mitsubishi (Japan)", "4A3": "Mitsubishi (USA)", "4A4": "Mitsubishi (USA)", "6MM": "Mitsubishi (Australia)",
    "JF1": "Subaru (Japan)", "JF2": "Subaru (Japan)", "4S3": "Subaru (USA)", "4S4": "Subaru (USA)",
    "JS1": "Suzuki (Japan)", "JS2": "Suzuki (Japan)", "JS3": "Suzuki (Japan)", "2S2": "Suzuki (Canada)", "2S3": "Suzuki (Canada)",
    "KMH": "Hyundai (South Korea)", "5NP": "Hyundai (USA)", "5NM": "Hyundai (USA)", "KM8": "Hyundai (South Korea)", "3KP": "Kia (Mexico)", "3KM": "Hyundai (Mexico)",
    "KNA": "Kia (South Korea)", "KND": "Kia (South Korea)", "KNM": "Renault Samsung (South Korea)", "5XY": "Kia (USA)", "5XX": "Kia (USA)", "U5Y": "Kia (Slovakia)", "U6Y": "Kia (Slovakia)",
    "5YJ": "Tesla (USA)", "7SA": "Tesla (USA)", "7G2": "Tesla (USA)", "LRW": "Tesla (China)", "XP7": "Tesla (Germany)", "SFZ": "Tesla (UK, Roadster)",
    "7FC": "Rivian (USA)", "7PD": "Rivian (USA)",
    "50E": "Lucid (USA)",
    "YV1": "Volvo (Sweden)", "YV4": "Volvo (Sweden)", "YV2": "Volvo Trucks (Sweden)", "YV3": "Volvo Buses (Sweden)", "4V4": "Volvo Trucks (USA)", "4V5": "Volvo Trucks (USA)", "4VA": "Volvo (USA)", "4VL": "Volvo (USA)", "7JR": "Volvo (USA)", "LVY": "Volvo (China)", "LYV": "Volvo (China)", "3CE": "Volvo Buses (Mexico)",
    "1VW": "Volkswagen (USA)", "3VW": "Volkswagen (Mexico)", "3VV": "Volkswagen (Mexico)", "WVW": "Volkswagen (Germany)", "WV1": "Volkswagen Commercial (Germany)", "WV2": "Volkswagen Commercial (Germany)", "WVG": "Volkswagen (Germany)", "9BW": "Volkswagen (Brazil)", "8AW": "Volkswagen (Argentina)", "XW8": "Volkswagen (Russia)", "LFV": "FAW-Volkswagen (China)", "LSV": "SAIC Volkswagen (China)",
    "WAU": "Audi (Germany)", "WA1": "Audi (Germany)", "TRU": "Audi (Hungary)", "WUA": "Audi Sport (Germany)",
    "WBA": "BMW (Germany)", "WBS": "BMW M (Germany)", "WBX": "BMW (Germany)", "WBY": "BMW i (Germany)", "WBW": "BMW (Germany)", "5UX": "BMW (USA)", "5YM": "BMW M (USA)", "4US": "BMW (USA)", "3MW": "BMW (Mexico)", "3MF": "BMW M (Mexico)",
    "WMW": "MINI (UK / Netherlands / Germany)",
    "WDB": "Mercedes-Benz (Germany)", "WDC": "Mercedes-Benz (Germany)", "WDD": "Mercedes-Benz (Germany)", "WDF": "Mercedes-Benz (Germany)", "W1K": "Mercedes-Benz (Germany)", "W1N": "Mercedes-Benz (Germany)", "W1V": "Mercedes-Benz (Germany)", "W1W": "Mercedes-Benz (Germany)", "W1X": "Mercedes-Benz (Germany)", "W1Y": "Mercedes-Benz (Germany)", "4JG": "Mercedes-Benz (USA)", "55S": "Mercedes-Benz (USA)", "WD3": "Mercedes-Benz (Germany)", "WD4": "Mercedes-Benz (Germany)",
    "WP0": "Porsche (Germany)", "WP1": "Porsche (Germany)",
    "SAJ": "Jaguar (UK)", "SAD": "Jaguar (UK)", "SAL": "Land Rover (UK)", "SA9": "McLaren (UK)", "SCF": "Aston Martin (UK)", "SCC": "Lotus (UK)", "SCA": "Rolls-Royce (UK)", "SCB": "Bentley (UK)",
    "ZFF": "Ferrari (Italy)", "ZHW": "Lamborghini (Italy)", "ZAM": "Maserati (Italy)", "ZAR": "Alfa Romeo (Italy)", "ZFA": "Fiat (Italy)", "ZLA": "Lancia (Italy)", "ZCF": "Iveco (Italy)",
    "VF1": "Renault (France)", "VF3": "Peugeot (France)", "VF7": "Citroën (France)", "VR1": "DS (France)", "VF6": "Renault Trucks (France)",
    "TMB": "Škoda (Czechia)", "TMP": "Škoda (Czechia)",
    "VSS": "SEAT (Spain)",
    "YS3": "Saab (Sweden)", "YK1": "Saab (Finland)",
    "5LM": "Lincoln (USA)", "5LT": "Lincoln (USA)", "2LM": "Lincoln (Canada)", "3LN": "Lincoln (Mexico)", "1LN": "Lincoln", "1LJ": "Lincoln", "1MR": "Lincoln",
    "1FU": "Freightliner", "1FV": "Freightliner", "3AL": "Freightliner (Mexico)", "1XK": "Kenworth", "1XP": "Peterbilt", "2NK": "Kenworth (Canada)", "2NP": "Peterbilt (Canada)", "1M1": "Mack", "1M2": "Mack", "1HS": "International", "1HT": "International", "3HA": "International (Mexico)", "4DR": "IC Bus", "1BA": "Blue Bird", "1BB": "Blue Bird",
    "1JJ": "Wabash", "1UY": "Utility Trailer", "1GR": "Great Dane", "5ZT": "Forest River", "4YD": "Keystone RV", "1F9": "Starcraft", "5ZT6": "Forest River",
    "1HD": "Harley-Davidson", "1HF": "Honda motorcycle (USA)", "JH2": "Honda motorcycle (Japan)", "JKA": "Kawasaki (Japan)", "JSK": "Kawasaki (Japan)", "JYA": "Yamaha (Japan)", "JKY": "Yamaha (Japan)", "ZD4": "Aprilia (Italy)", "ZDM": "Ducati (Italy)", "SMT": "Triumph (UK)", "VBK": "KTM (Austria)",
  };

  function normalizeVin(raw) {
    return String(raw || "").toUpperCase().replace(/[\s\-_.]/g, "");
  }

  function validateVin(vin) {
    if (!vin) return { ok: false, error: "Enter a VIN to decode." };
    if (vin.length !== 17) return { ok: false, error: "A VIN has exactly 17 characters; this one has " + vin.length + "." };
    const bad = Array.from(new Set(vin.split("").filter((c) => !/^[A-HJ-NPR-Z0-9]$/.test(c))));
    if (bad.length) {
      const forbidden = bad.filter((c) => "IOQ".includes(c));
      return {
        ok: false,
        error: forbidden.length
          ? "VINs never use the letter" + (forbidden.length > 1 ? "s " : " ") + forbidden.join(", ") + " (they look like 1 or 0). Check for typos."
          : "Invalid character(s): " + bad.join(", ") + ". A VIN uses only letters A–Z (except I, O, Q) and digits.",
      };
    }
    return { ok: true };
  }

  function checkDigit(vin) {
    let sum = 0;
    for (let i = 0; i < 17; i++) {
      const c = vin[i];
      const v = /[0-9]/.test(c) ? Number(c) : TRANSLIT[c];
      if (v === undefined) return null;
      sum += v * WEIGHTS[i];
    }
    const r = sum % 11;
    return r === 10 ? "X" : String(r);
  }

  function modelYears(vin) {
    const idx = YEAR_CODES.indexOf(vin[9]);
    if (idx < 0) return { primary: null, candidates: [] };
    const older = 1980 + idx;
    const newer = 2010 + idx;
    // North American rule: position 7 is numeric for model years 1980-2009, alphabetic for 2010-2039.
    const pos7Numeric = /[0-9]/.test(vin[6]);
    return { primary: pos7Numeric ? older : newer, candidates: [older, newer], pos7Numeric: pos7Numeric };
  }

  function countryOf(vin) {
    return COUNTRY_2[vin.slice(0, 2)] || COUNTRY_1[vin[0]] || "Unknown";
  }

  function manufacturerOf(vin) {
    const w3 = vin.slice(0, 3);
    if (WMI[w3]) return WMI[w3];
    return "";
  }

  function decodeVin(raw) {
    const vin = normalizeVin(raw);
    const v = validateVin(vin);
    if (!v.ok) return { vin: vin, valid: false, error: v.error };
    const expected = checkDigit(vin);
    const actual = vin[8];
    const years = modelYears(vin);
    return {
      vin: vin,
      valid: true,
      checkDigit: { expected: expected, actual: actual, pass: expected === actual },
      country: countryOf(vin),
      wmi: vin.slice(0, 3),
      manufacturer: manufacturerOf(vin),
      vds: vin.slice(3, 8),
      yearCode: vin[9],
      modelYear: years.primary,
      yearCandidates: years.candidates,
      pos7Numeric: years.pos7Numeric,
      plantCode: vin[10],
      serial: vin.slice(11, 17),
    };
  }

  const api = { normalizeVin: normalizeVin, validateVin: validateVin, checkDigit: checkDigit, decodeVin: decodeVin, modelYears: modelYears };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  if (typeof document === "undefined") return;

  // ---- Page -----------------------------------------------------------------
  const $ = (id) => document.getElementById(id);
  let allItems = [];
  let filtered = [];
  let shown = PAGE;
  let severity = "all";
  let meta = {};
  let lastDecode = null;

  function esc(s) {
    return String(s == null ? "" : s)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  const fmt = (n) => Number(n || 0).toLocaleString("en-US");

  function segClass(i) {
    if (i < 3) return "seg-wmi";
    if (i < 8) return "seg-vds";
    if (i === 8) return "seg-chk";
    if (i === 9) return "seg-year";
    if (i === 10) return "seg-plant";
    return "seg-serial";
  }

  function cell(k, v, s) {
    return '<div class="vin-cell"><div class="k">' + esc(k) + '</div><div class="v">' + esc(v) + "</div>" + (s ? '<div class="s">' + esc(s) + "</div>" : "") + "</div>";
  }

  function renderDecode(raw) {
    const res = decodeVin(raw);
    const box = $("vin-result");
    box.hidden = false;
    $("vin-shown").textContent = res.vin || "(empty)";
    const badge = $("vin-check-badge");
    if (!res.valid) {
      badge.className = "vin-badge vin-fail";
      badge.textContent = "Not a valid VIN format";
      $("vin-error").hidden = false;
      $("vin-error").textContent = res.error;
      $("vin-details").hidden = true;
      lastDecode = null;
      return;
    }
    $("vin-error").hidden = true;
    $("vin-details").hidden = false;
    lastDecode = res;
    const cd = res.checkDigit;
    if (cd.pass) {
      badge.className = "vin-badge vin-pass";
      badge.textContent = "Check digit OK (position 9 = " + cd.actual + ")";
    } else {
      badge.className = "vin-badge vin-fail";
      badge.textContent = "Check digit mismatch: expected " + cd.expected + ", found " + cd.actual;
    }
    $("vin-map").innerHTML = res.vin.split("").map((c, i) => '<span class="' + segClass(i) + '">' + esc(c) + "<small>" + (i + 1) + "</small></span>").join("");
    const yearNote = res.modelYear
      ? "Code " + res.yearCode + "; position 7 is " + (res.pos7Numeric ? "numeric → 1980–2009 cycle" : "a letter → 2010–2039 cycle") + " (also possible: " + res.yearCandidates.filter((y) => y !== res.modelYear).join(", ") + ")"
      : "Unknown year code";
    const northAmerica = /^[1-5]/.test(res.vin);
    $("vin-grid").innerHTML =
      cell("Country of origin (1–2)", res.country, "From WMI characters " + res.vin.slice(0, 2)) +
      cell("Manufacturer WMI (1–3)", res.wmi, res.manufacturer || "Manufacturer not in this page's WMI list") +
      cell("Vehicle attributes (4–8)", res.vds, "Model, body, engine and restraint coding (maker-specific)") +
      cell("Check digit (9)", cd.actual + (cd.pass ? " ✓" : " ✗ (expected " + cd.expected + ")"), cd.pass ? "Matches the NHTSA modulo-11 calculation" : "Does not match the NHTSA modulo-11 calculation") +
      cell("Model year (10)", res.modelYear ? String(res.modelYear) : "Unknown", yearNote) +
      cell("Plant code (11)", res.plantCode, "Assembly plant code assigned by the manufacturer") +
      cell("Serial number (12–17)", res.serial, "Sequential production number") +
      cell("Check-digit rule", northAmerica ? "Required (North America)" : "Required in North America", northAmerica ? "Position 9 must match for US/Canada/Mexico VINs" : "Many vehicles built outside North America do not use the check digit, so a mismatch is not always an error");
    const mk = res.manufacturer ? res.manufacturer.split(" (")[0].split(" / ")[0] : "";
    $("btn-filter-recalls").textContent = mk ? "Filter recalls for " + mk + (res.modelYear ? " " + res.modelYear : "") : "Filter recalls for this Make & Year";
    $("btn-filter-recalls").disabled = !mk;
  }

  // ---- Recall explorer ------------------------------------------------------
  function itemMakes(it) {
    return (it.makes && it.makes.length ? it.makes : String(it.make || "").split(", ")).map((m) => m.trim()).filter(Boolean);
  }

  function syncUrl() {
    const params = new URLSearchParams();
    const vin = normalizeVin($("vin-input").value);
    if (vin) params.set("vin", vin);
    const q = ($("rcl-q").value || "").trim();
    if (q) params.set("q", q);
    if ($("rcl-make").value !== "ALL") params.set("make", $("rcl-make").value);
    if ($("rcl-year").value !== "ALL") params.set("year", $("rcl-year").value);
    if (severity !== "all") params.set("sev", severity);
    if ($("rcl-sort").value !== "newest") params.set("sort", $("rcl-sort").value);
    const qs = params.toString();
    window.history.replaceState(null, "", window.location.pathname + (qs ? "?" + qs : "") + window.location.hash);
  }

  function setSeverity(s) {
    severity = s;
    document.querySelectorAll("[data-sev]").forEach((b) => b.classList.toggle("is-active", b.getAttribute("data-sev") === s));
  }

  function applyFilters(keepShown) {
    const q = ($("rcl-q").value || "").trim().toLowerCase();
    const make = $("rcl-make").value;
    const year = $("rcl-year").value;
    const sort = $("rcl-sort").value;
    const tokens = q ? q.split(/\s+/) : [];
    filtered = allItems.filter((it) => {
      if (make !== "ALL" && !itemMakes(it).some((m) => m.toLowerCase() === make.toLowerCase())) return false;
      if (year !== "ALL" && !(it.year_list || []).includes(Number(year))) return false;
      if (severity === "dnd" && !it.do_not_drive) return false;
      if (severity === "park" && !it.park_outside) return false;
      if (severity === "advisory" && !(it.do_not_drive || it.park_outside)) return false;
      if (tokens.length) {
        const hay = [it.campaign, it.make, itemMakes(it).join(" "), it.models, (it.model_list || []).join(" "), it.component, it.summary, it.consequence, it.remedy, it.mfr].join(" ").toLowerCase();
        if (!tokens.every((t) => hay.includes(t))) return false;
      }
      return true;
    });
    if (sort === "units") filtered.sort((a, b) => (b.units || 0) - (a.units || 0) || String(b.date).localeCompare(String(a.date)));
    else if (sort === "campaign") filtered.sort((a, b) => String(b.campaign).localeCompare(String(a.campaign)));
    else filtered.sort((a, b) => String(b.date).localeCompare(String(a.date)) || String(b.campaign).localeCompare(String(a.campaign)));
    if (!keepShown) shown = PAGE;
    syncUrl();
    renderStats();
    renderCards();
  }

  function renderStats() {
    $("stat-campaigns").textContent = fmt(filtered.length) + " / " + fmt(allItems.length);
    $("stat-units").textContent = fmt(filtered.reduce((s, it) => s + (it.units || 0), 0));
    $("stat-advisory").textContent = fmt(filtered.filter((it) => it.do_not_drive).length) + " / " + fmt(filtered.filter((it) => it.park_outside).length);
  }

  function badges(it) {
    let out = "";
    if (it.do_not_drive) out += '<span class="rec-sev rec-sev-1">Do Not Drive</span> ';
    if (it.park_outside) out += '<span class="rec-sev rec-sev-2">Park Outside</span> ';
    return out;
  }

  function renderCards() {
    $("rcl-count").textContent = fmt(filtered.length) + " of " + fmt(allItems.length) + " recall campaigns match";
    const box = $("rcl-cards");
    if (!filtered.length) {
      box.innerHTML = '<p class="hts-empty">No recall campaigns in this snapshot match your filters. Try a broader search, or check NHTSA.gov for older campaigns.</p>';
      $("rcl-page-info").textContent = "";
      $("btn-more").disabled = true;
      return;
    }
    const slice = filtered.slice(0, shown);
    box.innerHTML = slice.map((it) => {
      const url = it.url || ("https://www.nhtsa.gov/recalls?nhtsaId=" + encodeURIComponent(it.campaign));
      return (
        '<article class="vin-card">' +
        '<div class="vin-card-top"><h3><a class="tnd-link" href="' + esc(url) + '" target="_blank" rel="noopener noreferrer">' + esc(it.make) + " " + esc(it.models) + "</a></h3><div>" + badges(it) + "</div></div>" +
        '<div class="tnd-sub">NHTSA campaign <strong>' + esc(it.campaign) + "</strong> · Reported " + esc(it.date) + " · Model year" + (String(it.years).includes("–") ? "s" : "") + " " + esc(it.years || "—") +
        " · " + fmt(it.units) + " potential units · " + esc(it.mfr) + "</div>" +
        '<p><span class="lbl">Component:</span> ' + esc(it.component) + "</p>" +
        '<p><span class="lbl">Summary:</span> ' + esc(it.summary) + "</p>" +
        (it.consequence ? '<p><span class="lbl">Consequence:</span> ' + esc(it.consequence) + "</p>" : "") +
        (it.remedy ? '<p><span class="lbl">Remedy:</span> ' + esc(it.remedy) + "</p>" : "") +
        '<div><a class="tnd-link" href="' + esc(url) + '" target="_blank" rel="noopener noreferrer">View ' + esc(it.campaign) + " on NHTSA.gov →</a></div>" +
        "</article>"
      );
    }).join("");
    $("rcl-page-info").textContent = "Showing " + fmt(slice.length) + " of " + fmt(filtered.length) + " matching campaigns";
    $("btn-more").disabled = shown >= filtered.length;
  }

  function download(name, text, type) {
    const blob = new Blob([text], { type: type });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = name;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  function exportCsv() {
    const cols = ["campaign", "date", "mfr", "make", "models", "years", "component", "units", "do_not_drive", "park_outside", "summary", "consequence", "remedy", "url"];
    const cellv = (v) => {
      const s = Array.isArray(v) ? v.join("; ") : String(v == null ? "" : v);
      return /[",\n\r]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
    };
    const csv = [cols.join(",")].concat(filtered.map((r) => cols.map((c) => cellv(r[c])).join(","))).join("\n");
    download("nhtsa-vehicle-recalls.csv", csv, "text/csv;charset=utf-8");
  }

  function exportJson() {
    const items = filtered.map((r) => {
      const o = {};
      ["campaign", "date", "mfr", "make", "makes", "models", "years", "year_list", "component", "units", "do_not_drive", "park_outside", "summary", "consequence", "remedy", "url"].forEach((k) => { o[k] = r[k]; });
      return o;
    });
    download("nhtsa-vehicle-recalls-filtered.json", JSON.stringify({ exportedAt: new Date().toISOString(), source: meta.source || "NHTSA", count: items.length, items: items }, null, 2), "application/json");
  }

  function copyText(text, btn, done) {
    if (!navigator.clipboard) return;
    navigator.clipboard.writeText(text).then(() => {
      const old = btn.textContent;
      btn.textContent = done;
      setTimeout(() => { btn.textContent = old; }, 1600);
    });
  }

  function populateFilters() {
    const counts = new Map();
    allItems.forEach((it) => itemMakes(it).forEach((m) => counts.set(m, (counts.get(m) || 0) + 1)));
    const makes = Array.from(counts.keys()).sort((a, b) => a.localeCompare(b));
    $("rcl-make").innerHTML = '<option value="ALL">All makes (' + makes.length + ")</option>" +
      makes.map((m) => '<option value="' + esc(m) + '">' + esc(m) + " (" + counts.get(m) + ")</option>").join("");
    const years = new Set();
    allItems.forEach((it) => (it.year_list || []).forEach((y) => years.add(y)));
    $("rcl-year").innerHTML = '<option value="ALL">All model years</option>' +
      Array.from(years).sort((a, b) => b - a).map((y) => '<option value="' + y + '">' + y + "</option>").join("");
  }

  function selectMake(name) {
    const sel = $("rcl-make");
    const want = String(name || "").toLowerCase();
    const opt = Array.from(sel.options).find((o) => o.value.toLowerCase() === want);
    sel.value = opt ? opt.value : "ALL";
    return Boolean(opt);
  }

  function filterForDecoded() {
    if (!lastDecode) return;
    const mk = lastDecode.manufacturer ? lastDecode.manufacturer.split(" (")[0].split(" / ") : [];
    $("rcl-q").value = "";
    setSeverity("all");
    let found = false;
    mk.forEach((m) => { if (!found) found = selectMake(m); });
    if (!found) selectMake("");
    const y = lastDecode.modelYear ? String(lastDecode.modelYear) : "ALL";
    $("rcl-year").value = Array.from($("rcl-year").options).some((o) => o.value === y) ? y : "ALL";
    if (!found && mk.length) $("rcl-q").value = mk[0];
    applyFilters();
    $("recalls").scrollIntoView({ behavior: "smooth", block: "start" });
  }

  async function init() {
    const params = new URLSearchParams(window.location.search);
    if (params.get("q")) $("rcl-q").value = params.get("q");
    if (params.get("sort") && ["newest", "units", "campaign"].includes(params.get("sort"))) $("rcl-sort").value = params.get("sort");
    if (params.get("sev") && ["dnd", "park", "advisory"].includes(params.get("sev"))) setSeverity(params.get("sev"));

    $("vin-form").addEventListener("submit", (e) => {
      e.preventDefault();
      renderDecode($("vin-input").value);
      syncUrl();
    });
    $("vin-input").addEventListener("input", () => {
      const v = normalizeVin($("vin-input").value);
      if (v.length === 17) renderDecode(v);
    });
    $("btn-vin-clear").addEventListener("click", () => {
      $("vin-input").value = "";
      $("vin-result").hidden = true;
      lastDecode = null;
      syncUrl();
      $("vin-input").focus();
    });
    document.querySelectorAll("[data-vin]").forEach((b) => b.addEventListener("click", () => {
      $("vin-input").value = b.getAttribute("data-vin");
      renderDecode($("vin-input").value);
      syncUrl();
    }));
    $("btn-filter-recalls").addEventListener("click", filterForDecoded);

    $("rcl-q").addEventListener("input", () => applyFilters());
    ["rcl-make", "rcl-year", "rcl-sort"].forEach((id) => $(id).addEventListener("change", () => applyFilters()));
    document.querySelectorAll("[data-sev]").forEach((b) => b.addEventListener("click", () => {
      const s = b.getAttribute("data-sev");
      setSeverity(severity === s && s !== "all" ? "all" : s);
      applyFilters();
    }));
    $("btn-reset-filters").addEventListener("click", () => {
      $("rcl-q").value = "";
      $("rcl-make").value = "ALL";
      $("rcl-year").value = "ALL";
      $("rcl-sort").value = "newest";
      setSeverity("all");
      applyFilters();
    });
    $("btn-more").addEventListener("click", () => { shown += PAGE; renderCards(); });
    $("btn-export-csv").addEventListener("click", exportCsv);
    $("btn-export-json").addEventListener("click", exportJson);
    $("btn-share").addEventListener("click", () => copyText(window.location.href, $("btn-share"), "Link copied!"));
    $("btn-copy-cite").addEventListener("click", () => copyText($("cite-box").textContent.trim(), $("btn-copy-cite"), "Copied!"));

    if (params.get("vin")) {
      $("vin-input").value = params.get("vin");
      renderDecode(params.get("vin"));
    }

    try {
      const resp = await fetch("recalls-data.json");
      const data = await resp.json();
      meta = data;
      allItems = data.items || [];
      populateFilters();
      if (params.get("make")) selectMake(params.get("make"));
      if (params.get("year") && Array.from($("rcl-year").options).some((o) => o.value === params.get("year"))) $("rcl-year").value = params.get("year");
      const updated = data.updated || String(data.updated_at || "").slice(0, 10);
      if (updated) {
        $("stat-snapshot").textContent = updated;
        if ($("rcl-updated")) $("rcl-updated").textContent = updated;
      }
      if (data.date_range && $("rcl-range")) $("rcl-range").textContent = data.date_range.from + " to " + data.date_range.to;
      if ($("vin-total")) $("vin-total").textContent = fmt(allItems.length);
      applyFilters(false);
    } catch (err) {
      $("rcl-cards").innerHTML = '<p class="hts-empty">Could not load recalls-data.json. Try refreshing the page.</p>';
    }
  }

  document.addEventListener("DOMContentLoaded", init);
})();
