# Funnel plot to compare units: the StatsDirect help example (deaths after an operation in
# eight invented hospitals; the test workbook's Graphics worksheet columns Hospital, Deaths
# and Operations) in R
hospital <- paste("Hospital", LETTERS[1:8])
deaths <- c(35, 13, 86, 11, 19, 102, 4, 15)
operations <- c(400, 160, 900, 80, 240, 600, 120, 320)

# The target is the overall proportion of deaths.
proportion <- deaths / operations
target <- sum(deaths) / sum(operations)

# The exact binomial limit at cumulative probability p (Spiegelhalter, 2005): r is the
# smallest number of deaths whose cumulative probability at the target reaches p, and a
# interpolates between whole numbers of deaths.
limit <- function(n, p) {
  r <- qbinom(p, n, target)
  a <- (pbinom(r, n, target) - p) / dbinom(r, n, target)
  pmax(0, (r - a) / n)
}

# A hospital is marked only where its own number of deaths is beyond the limit: where so
# many deaths or more, or so few or fewer, have a probability at the target of no more
# than the tail area.
many <- pbinom(deaths - 1, operations, target, lower.tail = FALSE)
few <- pbinom(deaths, operations, target)
mark <- ifelse(many <= 0.001, "above 99.8% limit", ifelse(many <= 0.025, "above 95% limit",
        ifelse(few <= 0.001, "below 99.8% limit", ifelse(few <= 0.025, "below 95% limit", ""))))

six <- function(x) formatC(x, digits = 6, format = "f", drop0trailing = TRUE)
cat("Cases =", sum(operations), "  Events =", sum(deaths), "  Target =", six(target), "\n")
for (i in seq_along(hospital)) {
  n <- operations[i]
  cat(hospital[i], n, deaths[i], six(proportion[i]), six(limit(n, 0.025)), "to", six(limit(n, 0.975)),
      six(limit(n, 0.001)), "to", six(limit(n, 0.999)), mark[i], "\n")
}

# The plot: the 95% limits are dashed and the 99.8% limits solid.
n <- 1:max(operations)
plot(operations, proportion, xlim = c(0, max(operations)), ylim = c(0, 0.22), col = "steelblue",
     xlab = "Number of cases", ylab = "Proportion", main = "Funnel plot of Deaths by Hospital")
abline(h = target, col = "grey40")
for (p in c(0.025, 0.975)) lines(n, limit(n, p), lty = 2)
for (p in c(0.001, 0.999)) lines(n, limit(n, p), col = "red")
named <- grepl("99.8", mark)
text(operations[named], proportion[named], hospital[named], pos = 4, cex = 0.8)
