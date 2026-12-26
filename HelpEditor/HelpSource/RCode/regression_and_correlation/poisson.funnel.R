# Funnel plot after a Poisson regression: the StatsDirect help example (infections in ten
# invented hospitals; the test workbook's Regression worksheet columns Hospital, Infections,
# Bed-days, Surgical and Intensive care) in R
hospital <- rep(c("Alder", "Birch", "Cedar", "Elm", "Hazel", "Laurel", "Maple", "Oak",
                  "Rowan", "Willow"), each = 3)
ward <- rep(c("Medical", "Surgical", "Intensive care"), times = 10)
infections <- c(18, 23, 8, 11, 11, 4, 15, 21, 9, 61, 49, 23, 11, 15, 29,
                17, 16, 9, 5, 6, 4, 13, 16, 8, 17, 11, 9, 24, 19, 14)
days <- c(21400, 12800, 1900, 8200, 5100, 600, 14600, 9300, 1200, 30500, 17900, 3100,
          9700, 7600, 4800, 18300, 10400, 1500, 5300, 2900, 300, 25800, 15200, 2400,
          12100, 6700, 900, 16900, 11500, 1700)

# The Poisson regression has the kind of ward as its predictor, with medical wards as the
# group that the others are compared with, and the log of the bed-days as its offset.
ward <- relevel(factor(ward), "Medical")
fit <- glm(infections ~ ward + offset(log(days)), family = poisson)

# Each hospital's observed and expected infections, and its risk-adjusted rate per 1,000
# bed-days: observed / expected times the overall rate, which is the target.
bed_days <- tapply(days, hospital, sum)
observed <- tapply(infections, hospital, sum)
expected <- tapply(fitted(fit), hospital, sum)
overall <- 1000 * sum(infections) / sum(days)
rate <- observed / expected * overall

# The exact Poisson limit at cumulative probability p (Spiegelhalter, 2005), as a rate: r is
# the smallest number of infections whose cumulative probability reaches p where e are
# expected, and a interpolates between whole numbers of infections.
limit <- function(e, p) {
  r <- qpois(p, e)
  a <- (ppois(r, e) - p) / dpois(r, e)
  overall * pmax(0, (r - a) / e)
}

# A hospital is marked only where its own number of infections is beyond the limit: where
# so many or more, or so few or fewer, have a probability of no more than the tail area.
many <- ppois(observed - 1, expected, lower.tail = FALSE)
few <- ppois(observed, expected)
mark <- ifelse(many <= 0.001, "above 99.8% limit", ifelse(many <= 0.025, "above 95% limit",
        ifelse(few <= 0.001, "below 99.8% limit", ifelse(few <= 0.025, "below 95% limit", ""))))

six <- function(x) formatC(x, digits = 6, format = "f", drop0trailing = TRUE)
cat("Events observed =", sum(observed), "  Events expected =", six(sum(expected)), "\n")
cat("Bed-days =", sum(days), "  Overall rate per 1,000 =", six(overall), "\n")
for (h in names(observed)) {
  cat(h, bed_days[h], observed[h], six(expected[h]), six(observed[h] / expected[h]), six(rate[h]),
      six(limit(expected[h], 0.025)), "to", six(limit(expected[h], 0.975)),
      six(limit(expected[h], 0.001)), "to", six(limit(expected[h], 0.999)), mark[h], "\n")
}

# The plot: the 95% limits are dashed and the 99.8% limits solid.
e <- seq(0.5, max(expected), length.out = 400)
plot(expected, rate, xlim = c(0, max(expected)), ylim = c(0, 3.5), col = "steelblue",
     xlab = "Expected events", ylab = "Risk-adjusted rate per 1,000",
     main = "Funnel plot of Infections by Hospital")
abline(h = overall, col = "grey40")
for (p in c(0.025, 0.975)) lines(e, limit(e, p), lty = 2)
for (p in c(0.001, 0.999)) lines(e, limit(e, p), col = "red")
named <- grepl("99.8", mark)
text(expected[named], rate[named], names(rate)[named], pos = 2, cex = 0.8)
