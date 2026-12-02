# Story processor write observations

Count writes at the batch boundary so option count and conditional
author creation are reflected in the observation. Keep counters in
async-local storage to isolate overlapping invocations. Separate
writes submitted to a commit from writes whose commit returned.
