---
title: 'Ethernaut: Fallout'
description: 'Ethernaut Web3 Wargame - Level 02: Fallout'
publishDate: 2026-12-23
readingMinutes: 10
tags: [web3, ethernaut, javascript, solidity]
language: English
draft: false
comment: false
---

Hi, this time I'll work through **Fallout**, Level 2 of Ethernaut.

## Challenge Description

<img src="/images/en/ethernaut_fallout/fallout.svg" alt="Fallout level illustration" width="493" height="299" />

Claim ownership of the contract below to complete this level.

Things that might help

- Solidity Remix IDE

### Solidity Code

```solidity
// SPDX-License-Identifier: MIT
pragma solidity ^0.6.0;

import "openzeppelin-contracts-06/math/SafeMath.sol";

contract Fallout {
    using SafeMath for uint256;

    mapping(address => uint256) allocations;
    address payable public owner;

    /* constructor */
    function Fal1out() public payable {
        owner = msg.sender;
        allocations[owner] = msg.value;
    }

    modifier onlyOwner() {
        require(msg.sender == owner, "caller is not the owner");
        _;
    }

    function allocate() public payable {
        allocations[msg.sender] = allocations[msg.sender].add(msg.value);
    }

    function sendAllocation(address payable allocator) public {
        require(allocations[allocator] > 0);
        allocator.transfer(allocations[allocator]);
    }

    function collectAllocations() public onlyOwner {
        msg.sender.transfer(address(this).balance);
    }

    function allocatorBalance(address allocator) public view returns (uint256) {
        return allocations[allocator];
    }
}
```

## Challenge Analysis

The goal here is to claim ownership of the contract.

In [Ethernaut: Fallback](/blog/ethernaut-level-01/), we had to claim ownership **and** reduce the contract balance to zero. This time, we only need to change `owner` to our address.

The challenge mentions `Solidity Remix IDE`. [Remix IDE](https://app.remix.live) lets us develop Solidity smart contracts in the browser, though we don't need it to solve this level.

There is no actual constructor, so `owner` has the default address value, `0x0000000000000000000000000000000000000000`, when the instance is first created. We can see that in the console.

![Zero address returned by contract.owner() after creating the instance](/images/en/ethernaut_fallout/owner-before.png)

And `player` is my wallet address.

![Wallet address returned by player](/images/en/ethernaut_fallout/player-address.png)

### Fal1out()?

The challenge and contract are named `Fallout`, but I noticed a function with an almost identical name: `Fal1out()`.

Its second `l` is actually the digit `1`.

```solidity
    /* constructor */
    function Fal1out() public payable {
        owner = msg.sender;
        allocations[owner] = msg.value;
    }
```

The comment says `/* constructor */`, but it is only a comment.

`Fal1out()` is a `public payable` function, **not an actual constructor**, so anyone can call it after deployment.

Inside the function, `owner` is set to `msg.sender`, the address that called it.

## Solution

`Fal1out()` has no access restriction such as `onlyOwner`, so anyone can call it repeatedly.

In the browser developer tools, I ran `await contract.Fal1out()`. This executes `owner = msg.sender` and makes my wallet the new owner.

The function is `payable`, but it does not require a nonzero payment, so I didn't need to send any ETH.

After the call, I checked that `contract.owner()` matches `player`.

![contract.owner() matches player after calling Fal1out()](/images/en/ethernaut_fallout/owner-after.png)

This challenge only requires `owner` to be my address.

Once I confirmed the change, I submitted the instance and completed the level.

![Fallout level completion message](/images/en/ethernaut_fallout/level-complete.png)

