---
title: 'Ethernaut: Coin Flip'
description: 'Ethernaut Web3 Wargame - Level 03: Coin Flip'
publishDate: 2026-12-24
readingMinutes: 10
tags: [web3, ethernaut, javascript, solidity]
language: 한국어
draft: false
comment: false
---


## 문제 지문

<img src="/images/ko/ethernaut_/" alt=" 레벨 그림" width="493" height="299" />

This is a coin flipping game where you need to build up your winning streak by guessing the outcome of a coin flip. To complete this level you'll need to use your psychic abilities to guess the correct outcome 10 times in a row.

  Things that might help

- See the "?" page above in the top right corner menu, section "Beyond the console"

### Solidity Code

```solidity
// SPDX-License-Identifier: MIT
pragma solidity ^0.8.0;

contract CoinFlip {
    uint256 public consecutiveWins;
    uint256 lastHash;
    uint256 FACTOR = 57896044618658097711785492504343953926634992332820282019728792003956564819968;

    constructor() {
        consecutiveWins = 0;
    }

    function flip(bool _guess) public returns (bool) {
        uint256 blockValue = uint256(blockhash(block.number - 1));

        if (lastHash == blockValue) {
            revert();
        }

        lastHash = blockValue;
        uint256 coinFlip = blockValue / FACTOR;
        bool side = coinFlip == 1 ? true : false;

        if (side == _guess) {
            consecutiveWins++;
            return true;
        } else {
            consecutiveWins = 0;
            return false;
        }
    }
}
```

## 문제 분석

이번 문제는 동전 던지기 게임에서 10번 연속 맞춰야 레벨을 클리어할 수 있습니다.



## 문제 풀이
