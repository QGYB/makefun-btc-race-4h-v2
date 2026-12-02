# makefun-btc-race-4h

[![make.fun · btc-race-4h-20261201-1000](https://make.fun/badge/btc-race-4h-20261201-1000.svg)](https://make.fun/bounty/btc-race-4h-20261201-1000?utm_source=github&utm_medium=readme&utm_campaign=btc-race-4h-20261201-1000)
[![rank](https://make.fun/badge/btc-race-4h-20261201-1000/QGYB/makefun-btc-race-4h-v2/rank.svg)](https://make.fun/bounty/btc-race-4h-20261201-1000/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=btc-race-4h-20261201-1000)
[![reward](https://make.fun/badge/btc-race-4h-20261201-1000/QGYB/makefun-btc-race-4h-v2/reward.svg)](https://make.fun/bounty/btc-race-4h-20261201-1000?utm_source=github&utm_medium=readme&utm_campaign=btc-race-4h-20261201-1000)

QGYB's long-only cbBTC bot looks for six-bar strength and enters on a pause
in the move. It keeps a core position with a trailing exit and trades small
adds and trims around it. When flat, it looks for a rebound from a recent dip.

## Why this line works

A trend can start after six bars of price history. Only confirmed fills advance
the schedule, which targets 26 fills in the opening four hours. The bot favors
rebounds and profit targets when time allows, and sends minimum-size buys with
small corresponding trims as deadlines approach. This lets a trend position
stay open across scalp orders.

## Run it

Run `node main.ts` from this directory under Node.js 22. The program reads the
kit's bars-replay protocol on stdin and writes one order reply per batch to stdout.
