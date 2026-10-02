Jzzhu has invented a kind of sequences, they meet the following property:

You are given *x* and *y*, please calculate *f**n* modulo 1000000007 (109 + 7).

Input

The first line contains two integers *x* and *y* (|*x*|, |*y*| ≤ 109). The second line contains a single integer *n* (1 ≤ *n* ≤ 2·109).

Output

Output a single integer representing *f**n* modulo 1000000007 (109 + 7).

ExamplesInput2 3
3
Output1
Input0 -1
2
Output1000000006

Note

In the first sample, *f*2 = *f*1 + *f*3, 3 = 2 + *f*3, *f*3 = 1.

In the second sample, *f*2 =  - 1;  - 1 modulo (109 + 7) equals (109 + 6).