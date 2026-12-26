# ============================================================================
# scripts/generate_demo_data.R
# Reprodukowalny generator w pełni symulowanych danych dla trybu Demo (N = 54 + 1 późny)
# Użycie: Rscript scripts/generate_demo_data.R
# Wymagania: base R + jsonlite
# ============================================================================

suppressPackageStartupMessages({
  library(jsonlite)
})

set.seed(20261209)

clamp <- function(x, lo, hi) pmax(lo, pmin(hi, x))

make_k5b <- function(i) {
  icons <- c(
    "KOT", "RAK", "KLU", "SLN",
    "ROW", "SOW", "GOR", "GIT",
    "PAR", "PAL", "ZOL", "LOD",
    "ZEG", "KRN", "BAL", "LIS"
  )
  n <- length(icons)
  i1 <- ((i - 1) %% n) + 1
  i2 <- ((i * 5 + 2) %% n) + 1
  if (i2 == i1) i2 <- (i2 %% n) + 1
  i3 <- ((i * 11 + 6) %% n) + 1
  while (i3 == i1 || i3 == i2) i3 <- (i3 %% n) + 1
  num <- ((i * 17 + 5) %% 99) + 1
  sprintf("%s-%s-%s-%d", icons[i1], icons[i2], icons[i3], num)
}

iso_utc <- function(base_posix, offset_sec) {
  format(base_posix + offset_sec, "%Y-%m-%dT%H:%M:00Z", tz = "UTC")
}

calc_arousal <- function(e, f, s) {
  round((e + f + (11 - s)) / 3, 2)
}

base_time <- as.POSIXct("2026-12-09 09:00:00", tz = "UTC")
next_day_time <- as.POSIXct("2026-12-10 11:15:00", tz = "UTC")

t0_list <- list()
t1_list <- list()

# ----------------------------------------------------------------------------
# 1. 48 poprawnych, sparowanych obserwacji (po 16 w grupach Kawa, Woda, Bez napoju)
#    Efekt oczekiwań placebo:
#    - Kawa: silniejszy wzrost subiektywnego pobudzenia i wyższa samoocena sprawności
#    - Woda / Bez napoju: brak istotnego wzrostu pobudzenia, niższa samoocena
#    - Behawioralny Flanker: zbliżony wynik netto i RT we wszystkich 3 grupach
# ----------------------------------------------------------------------------
groups_main <- c(rep("Kawa", 16), rep("Woda", 16), rep("Bez napoju", 16))
coffee_freqs <- c("Codziennie", "Kilka razy w tygodniu", "Rzadko lub wcale")
cue_pool <- c(
  "Mniejsza senność / większe pobudzenie",
  "Lepsze skupienie",
  "Poprawa nastroju",
  "Szybsze bicie serca / lekkie drżenie"
)

for (i in seq_along(groups_main)) {
  g <- groups_main[i]
  cid <- sprintf("cid_demo_%03d", i)
  code <- make_k5b(i)
  t0_offset <- round(runif(1, 0, 120))
  elapsed_min <- runif(1, 16, 24)
  t1_offset <- t0_offset + round(elapsed_min * 60)

  # Bazowe T0 (zbliżone między grupami dzięki randomizacji)
  e0 <- clamp(round(rnorm(1, 5.1, 1.3)), 1, 10)
  f0 <- clamp(round(rnorm(1, 5.3, 1.3)), 1, 10)
  s0 <- clamp(round(rnorm(1, 5.8, 1.4)), 1, 10)

  freq <- sample(coffee_freqs, 1, prob = c(0.45, 0.35, 0.20))
  caf4h <- sample(c("Tak", "Nie"), 1, prob = c(0.25, 0.75))

  # T1: efekt oczekiwań w subiektywnym pobudzeniu
  if (g == "Kawa") {
    e1 <- clamp(round(e0 + rnorm(1, 1.5, 0.9)), 1, 10)
    f1 <- clamp(round(f0 + rnorm(1, 1.2, 0.9)), 1, 10)
    s1 <- clamp(round(s0 - rnorm(1, 1.4, 0.9)), 1, 10)
    perf_subj <- clamp(round(rnorm(1, 7.5, 1.1)), 1, 10)
    coffee_eff <- clamp(round(rnorm(1, 6.4, 1.8)), 1, 10)
    if (coffee_eff <= 2) {
      cues <- list("Nie czuję żadnego działania")
    } else {
      n_cues <- sample(1:3, 1, prob = c(0.45, 0.40, 0.15))
      cues <- as.list(sample(cue_pool, n_cues, prob = c(0.38, 0.32, 0.18, 0.12)))
    }
  } else if (g == "Woda") {
    e1 <- clamp(round(e0 + rnorm(1, 0.1, 0.8)), 1, 10)
    f1 <- clamp(round(f0 + rnorm(1, 0.1, 0.8)), 1, 10)
    s1 <- clamp(round(s0 - rnorm(1, 0.0, 0.8)), 1, 10)
    perf_subj <- clamp(round(rnorm(1, 5.8, 1.2)), 1, 10)
    coffee_eff <- ""
    cues <- list()
  } else {
    e1 <- clamp(round(e0 + rnorm(1, -0.2, 0.8)), 1, 10)
    f1 <- clamp(round(f0 + rnorm(1, -0.1, 0.8)), 1, 10)
    s1 <- clamp(round(s0 + rnorm(1, 0.2, 0.8)), 1, 10)
    perf_subj <- clamp(round(rnorm(1, 5.6, 1.2)), 1, 10)
    coffee_eff <- ""
    cues <- list()
  }

  # Behawioralny Flanker: prawostronnie skośne mediany RT (~380–520 ms), zbliżone między grupami
  med_rt <- clamp(round(365 + rlnorm(1, meanlog = 4.25, sdlog = 0.36)), 380, 520)
  flanker_eff <- clamp(round(rnorm(1, 44, 11)), 28, 65)

  # Liczba prób w 45 s powiązana odwrotnie z RT (fixation 250 + ISI 100 + RT)
  total_trials <- clamp(round(45000 / (350 + med_rt) + rnorm(1, 0, 2)), 42, 60)
  timeouts <- rbinom(1, 2, 0.12)
  answered <- total_trials - timeouts
  wrong <- clamp(rbinom(1, answered, 0.045), 0, 5)
  correct <- answered - wrong
  net <- correct - wrong - timeouts
  acc_pct <- round((correct / total_trials) * 100)

  t0_list[[length(t0_list) + 1]] <- list(
    session_id = "2026-12-09",
    client_ts = iso_utc(base_time, t0_offset),
    client_id = cid,
    code = code,
    group = g,
    coffee_freq = freq,
    caffeine_today = caf4h,
    energy_t0 = e0,
    focus_t0 = f0,
    sleepiness_t0 = s0,
    arousal_t0 = calc_arousal(e0, f0, s0)
  )

  t1_list[[length(t1_list) + 1]] <- list(
    session_id = "2026-12-09",
    client_ts = iso_utc(base_time, t1_offset),
    client_id = cid,
    code = code,
    group = g,
    practice_attempts = sample(c(1L, 1L, 1L, 2L), 1),
    practice_passed = TRUE,
    flanker_net = net,
    flanker_correct = correct,
    flanker_wrong = wrong,
    flanker_timeouts = timeouts,
    flanker_answered = answered,
    flanker_total = total_trials,
    flanker_acc_pct = acc_pct,
    flanker_med_rt_ms = med_rt,
    flanker_effect_ms = flanker_eff,
    perf_subj = perf_subj,
    energy_t1 = e1,
    focus_t1 = f1,
    sleepiness_t1 = s1,
    arousal_t1 = calc_arousal(e1, f1, s1),
    coffee_effect = coffee_eff,
    coffee_cues = cues
  )
}

# ----------------------------------------------------------------------------
# 2. 6 celowych przypadków brzegowych Flankera (N = 49..54)
#    Testują wszystkie gałęzie isValidFlankerRow():
#    #1 błąd instrukcji (2-AFC klikanie bocznych: 48% trafności przy normalnym RT) -> ODRZUCONY
#    #2 pułapka timeoutów (total = 16 >= 15, acc = 63% >= 60%, RT = 460 ms, ale answered = 12 < 15) -> ODRZUCONY
#    #3 spam klikania (RT = 145 ms < 180 ms przy acc = 80%) -> ODRZUCONY
#    #4 pusty przebieg (0 odpowiedzi, same timeouty) -> ODRZUCONY
#    #5 skrajnie niska trafność (10% trafności, wynik netto -40) -> ODRZUCONY
#    #6 dokładnie na progu (acc = 60%, answered = 15, RT = 180 ms) -> PRZECHODZI
# ----------------------------------------------------------------------------
edge_specs <- list(
  list(
    idx = 49, group = "Kawa", label = "instruction_misunderstanding_48pct",
    practice_attempts = 3L, practice_passed = FALSE,
    correct = 23L, wrong = 25L, timeouts = 0L, med_rt = 435L, eff = 12L,
    perf_subj = 7L, coffee_eff = 7L, cues = list("Lepsze skupienie")
  ),
  list(
    idx = 50, group = "Woda", label = "timeout_trap_answered_12",
    practice_attempts = 2L, practice_passed = TRUE,
    correct = 10L, wrong = 2L, timeouts = 4L, med_rt = 460L, eff = 40L,
    perf_subj = 5L, coffee_eff = "", cues = list()
  ),
  list(
    idx = 51, group = "Kawa", label = "spam_rt_145ms",
    practice_attempts = 2L, practice_passed = TRUE,
    correct = 44L, wrong = 11L, timeouts = 0L, med_rt = 145L, eff = 8L,
    perf_subj = 9L, coffee_eff = 8L, cues = list("Mniejsza senność / większe pobudzenie")
  ),
  list(
    idx = 52, group = "Bez napoju", label = "empty_zero_answered",
    practice_attempts = 1L, practice_passed = TRUE,
    correct = 0L, wrong = 0L, timeouts = 24L, med_rt = "", eff = "",
    perf_subj = 2L, coffee_eff = "", cues = list()
  ),
  list(
    idx = 53, group = "Woda", label = "extreme_negative_10pct",
    practice_attempts = 3L, practice_passed = FALSE,
    correct = 5L, wrong = 45L, timeouts = 0L, med_rt = 360L, eff = -5L,
    perf_subj = 3L, coffee_eff = "", cues = list()
  ),
  list(
    idx = 54, group = "Bez napoju", label = "boundary_pass_60pct_15ans_180ms",
    practice_attempts = 1L, practice_passed = TRUE,
    correct = 9L, wrong = 6L, timeouts = 0L, med_rt = 180L, eff = 32L,
    perf_subj = 6L, coffee_eff = "", cues = list()
  )
)

for (spec in edge_specs) {
  cid <- sprintf("cid_edge_%03d", spec$idx)
  code <- make_k5b(spec$idx)
  answered <- spec$correct + spec$wrong
  total <- answered + spec$timeouts
  net <- spec$correct - spec$wrong - spec$timeouts
  acc <- if (total > 0) round((spec$correct / total) * 100) else 0L

  e0 <- 5L; f0 <- 5L; s0 <- 6L
  e1 <- if (spec$group == "Kawa") 7L else 5L
  f1 <- if (spec$group == "Kawa") 6L else 5L
  s1 <- if (spec$group == "Kawa") 4L else 6L

  t0_list[[length(t0_list) + 1]] <- list(
    session_id = "2026-12-09",
    client_ts = iso_utc(base_time, 90 + spec$idx),
    client_id = cid,
    code = code,
    group = spec$group,
    coffee_freq = "Kilka razy w tygodniu",
    caffeine_today = "Nie",
    energy_t0 = e0,
    focus_t0 = f0,
    sleepiness_t0 = s0,
    arousal_t0 = calc_arousal(e0, f0, s0)
  )

  t1_list[[length(t1_list) + 1]] <- list(
    session_id = "2026-12-09",
    client_ts = iso_utc(base_time, 90 + spec$idx + 1180),
    client_id = cid,
    code = code,
    group = spec$group,
    practice_attempts = spec$practice_attempts,
    practice_passed = spec$practice_passed,
    flanker_net = net,
    flanker_correct = spec$correct,
    flanker_wrong = spec$wrong,
    flanker_timeouts = spec$timeouts,
    flanker_answered = answered,
    flanker_total = total,
    flanker_acc_pct = acc,
    flanker_med_rt_ms = spec$med_rt,
    flanker_effect_ms = spec$eff,
    perf_subj = spec$perf_subj,
    energy_t1 = e1,
    focus_t1 = f1,
    sleepiness_t1 = s1,
    arousal_t1 = calc_arousal(e1, f1, s1),
    coffee_effect = spec$coffee_eff,
    coffee_cues = spec$cues
  )
}

# ----------------------------------------------------------------------------
# 3. 2 celowe rekordy niesparowane (symulacja rozpadu WebView + literówki / brak T1)
#    - 1 rekord T0 bez T1 (uczestnik wyszedł przed przerwą)
#    - 1 rekord T1 bez T0 (inny client_id i inny SGIC — demonstruje licznik Niesparowane)
# ----------------------------------------------------------------------------
t0_list[[length(t0_list) + 1]] <- list(
  session_id = "2026-12-09",
  client_ts = iso_utc(base_time, 145),
  client_id = "cid_unpaired_t0",
  code = "KOT-SLN-ZEG-42",
  group = "Woda",
  coffee_freq = "Codziennie",
  caffeine_today = "Nie",
  energy_t0 = 5L,
  focus_t0 = 5L,
  sleepiness_t0 = 6L,
  arousal_t0 = calc_arousal(5L, 5L, 6L)
)

t1_list[[length(t1_list) + 1]] <- list(
  session_id = "2026-12-09",
  client_ts = iso_utc(base_time, 1360),
  client_id = "cid_unpaired_t1",
  code = "KOT-SLN-ZEG-49",
  group = "Woda",
  practice_attempts = 1L,
  practice_passed = TRUE,
  flanker_net = 45L,
  flanker_correct = 47L,
  flanker_wrong = 2L,
  flanker_timeouts = 0L,
  flanker_answered = 49L,
  flanker_total = 49L,
  flanker_acc_pct = 96L,
  flanker_med_rt_ms = 455L,
  flanker_effect_ms = 42L,
  perf_subj = 6L,
  energy_t1 = 5L,
  focus_t1 = 6L,
  sleepiness_t1 = 5L,
  arousal_t1 = calc_arousal(5L, 6L, 5L),
  coffee_effect = "",
  coffee_cues = list()
)

# ----------------------------------------------------------------------------
# 4. 1 spóźniony wpis z dnia następnego (session_id = "2026-12-10")
#    Demonstruje izolację sesji w panelu wyników (domyślny widok pokazuje 2026-12-09)
# ----------------------------------------------------------------------------
t0_list[[length(t0_list) + 1]] <- list(
  session_id = "2026-12-10",
  client_ts = iso_utc(next_day_time, 0),
  client_id = "cid_late_001",
  code = "LIS-PAL-BAL-83",
  group = "Kawa",
  coffee_freq = "Codziennie",
  caffeine_today = "Tak",
  energy_t0 = 6L,
  focus_t0 = 6L,
  sleepiness_t0 = 4L,
  arousal_t0 = calc_arousal(6L, 6L, 4L)
)

t1_list[[length(t1_list) + 1]] <- list(
  session_id = "2026-12-10",
  client_ts = iso_utc(next_day_time, 1200),
  client_id = "cid_late_001",
  code = "LIS-PAL-BAL-83",
  group = "Kawa",
  practice_attempts = 1L,
  practice_passed = TRUE,
  flanker_net = 47L,
  flanker_correct = 49L,
  flanker_wrong = 2L,
  flanker_timeouts = 0L,
  flanker_answered = 51L,
  flanker_total = 51L,
  flanker_acc_pct = 96L,
  flanker_med_rt_ms = 440L,
  flanker_effect_ms = 39L,
  perf_subj = 8L,
  energy_t1 = 8L,
  focus_t1 = 7L,
  sleepiness_t1 = 3L,
  arousal_t1 = calc_arousal(8L, 7L, 3L),
  coffee_effect = 7L,
  coffee_cues = list("Lepsze skupienie", "Poprawa nastroju")
)

payload <- list(
  ok = TRUE,
  synthetic = TRUE,
  seed = 20261209L,
  default_session = "2026-12-09",
  accepting_responses = TRUE,
  sessions = list("2026-12-09", "2026-12-10"),
  t0 = t0_list,
  t1 = t1_list
)

dir.create("data", showWarnings = FALSE, recursive = TRUE)
out_path <- file.path("data", "demo-data.json")
write_json(payload, out_path, auto_unbox = TRUE, pretty = TRUE)

cat(sprintf("Generated %s (t0=%d, t1=%d)\n", out_path, length(t0_list), length(t1_list)))
