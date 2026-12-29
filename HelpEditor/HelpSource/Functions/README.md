# Methods and accuracy of the worksheet functions (draft)

`function-methods.tsv` has one row for each probability function: its method, the references (ids in `Content/references/reference_list.htm`), the Help page that describes the method further, a formula whose answer differs from Excel's with the exact answer and those of StatsDirect and Excel, and the least number of right figures in the test. A row without an example is a function whose answers do not differ in a way worth showing.

`accuracy/precise.py` makes the list of formulas and judges the answers in decimal arithmetic of 60 figures, without a statistics library:

    python precise.py make list.txt
    python precise.py judge excel.txt engine.txt judged.txt

`accuracy/nist.py` does the same with the Statistical Reference Datasets of the American National Institute of Standards and Technology, in exact fractions. An answer is held against the exact one for the data as published, which is NIST's certified value; the most that is possible is the exact answer for the data as a cell holds them. Michelson and Longley are read from StatsDirect's Example workbook:

    python nist.py make test.xlsx list.txt
    python nist.py judge test.xlsx excel.txt engine.txt

A line of `excel.txt` is: worksheet, row, kind, formula, answer. A line of `engine.txt` is: formula, answer, use or view. The parts of a line are separated by tabs.

The figures come from Excel for Windows 16.0 (build 20625) and from the formula engine of StatsDirect for Mac at commit 2560bdae (branch mac-1.4.0), on 29 December 2026. Ordinary arguments are probabilities from 0.000001 to 0.999999, with no other argument above 10,000. Formulas whose exact answer lies outside the range of double precision are not counted.
