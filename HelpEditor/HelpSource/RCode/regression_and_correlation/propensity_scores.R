# Propensity scores and regression: the StatsDirect help example (the job training
# data of the MatchIt package, 185 trainees and 429 controls; the Example workbook's
# Regression worksheet columns Training ID to Earnings 1978 hold the same rows) in R.
# The weighting part uses base R alone. The matching part uses the MatchIt package,
# which also supplies the data, so install it first with install.packages("MatchIt")
library(MatchIt)
data(lalonde)
d <- lalonde
z <- d$treat
y <- d$re78
two <- function(x) formatC(x, digits = 2, format = "f", big.mark = ",")
three <- function(x) formatC(x, digits = 3, format = "f")

# Propensity score: logistic regression of training on the seven baseline variables,
# with a linear term for each of the four continuous ones
ps <- glm(treat ~ age + educ + race + married + nodegree + re74 + re75,
          family = binomial, data = d)
e <- fitted(ps)

# Weighting to the people who received treatment (ATT): weight 1 for each trainee
# and e / (1 - e) for each control; the effective sample size of each group
w <- ifelse(z == 1, 1, e / (1 - e))
ess <- tapply(w, z, function(v) sum(v)^2 / sum(v^2))
cat("Effective n: treated", formatC(ess["1"], digits = 1, format = "f"),
    " control", formatC(ess["0"], digits = 1, format = "f"),
    " largest weight", three(max(w)), "\n")

# Balance: standardised mean differences, treated minus control, divided by the
# standard deviation of the original treated group (p(1 - p) for a proportion)
smd <- function(x, weights) {
  spread <- if (all(x %in% 0:1)) sqrt(mean(x[z == 1]) * (1 - mean(x[z == 1]))) else sd(x[z == 1])
  (weighted.mean(x[z == 1], weights[z == 1]) - weighted.mean(x[z == 0], weights[z == 0])) / spread
}
measures <- list("Age" = d$age, "Under 25" = as.numeric(d$age < 25),
                 "Race = black" = as.numeric(d$race == "black"), "Earnings 1974" = d$re74)
for (name in names(measures))
  cat(name, "SMD before", three(smd(measures[[name]], rep(1, nrow(d)))),
      " after weighting", three(smd(measures[[name]], w)), "\n")

# Weighted regression of the outcome on treatment alone: the difference in weighted
# means. Its standard error comes from the sandwich for the two models together
# (score model and outcome model), so that it allows for estimating the scores
X <- model.matrix(ps)
Z <- cbind(1, z)
b <- solve(crossprod(Z * w, Z), crossprod(Z * w, y))
r <- as.vector(y - Z %*% b)
psi <- cbind((z - e) * X, w * r * Z)
A <- rbind(cbind(crossprod(X * (e * (1 - e)), X), matrix(0, ncol(X), 2)),
           cbind(-crossprod(Z * ((1 - z) * e / (1 - e) * r), X), crossprod(Z * w, Z)))
V <- solve(A) %*% crossprod(psi) %*% t(solve(A))
se <- sqrt(V[ncol(X) + 2, ncol(X) + 2])
cat("Weighting: treated mean", two(b[1] + b[2]), " control mean", two(b[1]),
    " difference", two(b[2]), " standard error", two(se), "\n")
cat("95% confidence interval", two(b[2] - qnorm(0.975) * se), "to",
    two(b[2] + qnorm(0.975) * se), "\n")

# Matching: one control for each trainee, nearest propensity score, without
# replacement, highest score first; then the paired comparison of earnings
paired <- function(m) {
  pairs <- m$match.matrix[!is.na(m$match.matrix[, 1]), , drop = FALSE]
  treated <- y[match(rownames(pairs), rownames(d))]
  control <- y[match(pairs[, 1], rownames(d))]
  t <- t.test(treated, control, paired = TRUE)
  cat(nrow(pairs), "pairs: treated mean", two(mean(treated)), " control mean",
      two(mean(control)), " difference", two(t$estimate), "\n")
  cat("95% confidence interval", two(t$conf.int[1]), "to", two(t$conf.int[2]), "\n")
}
model <- treat ~ age + educ + race + married + nodegree + re74 + re75
paired(matchit(model, data = d, method = "nearest", distance = "glm", m.order = "largest"))

# The same with a caliper of 0.2 standard deviations of the logit of the score
paired(matchit(model, data = d, method = "nearest", distance = "glm",
               link = "linear.logit", m.order = "largest", caliper = 0.2, std.caliper = TRUE))
