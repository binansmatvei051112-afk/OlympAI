A permutation *p* of size *n* is an array such that every integer from 1 to *n* occurs exactly once in this array.

Let's call a permutation an almost identity permutation iff there exist at least *n* - *k* indices *i* (1 ≤ *i* ≤ *n*) such that *p**i* = *i*.

Your task is to count the number of almost identity permutations for given numbers *n* and *k*.

Input

The first line contains two integers *n* and *k* (4 ≤ *n* ≤ 1000, 1 ≤ *k* ≤ 4).

Output

Print the number of almost identity permutations for given *n* and *k*.

ExamplesInput4 1
Output1
Input4 2
Output7
Input5 3
Output31
Input5 4
Output76