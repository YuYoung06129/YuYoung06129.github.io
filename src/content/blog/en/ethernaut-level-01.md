---
title: 'Ethernaut: Fallback'
description: 'Ethernaut Web3 Wargame - Level 01: Fallback'
publishDate: 2026-12-22
readingMinutes: 30
tags: [web3, ethernaut, javascript, solidity]
language: English
draft: false
comment: false
---

Hi, following [Ethernaut: Hello Ethernaut](/blog/ethernaut-level-00/), I'll work through the second challenge, **Fallback**.

## Challenge Description

<img src="/images/en/ethernaut_fallback/fallback.svg" alt="Fallback level illustration" width="493" height="299" />

Look carefully at the contract's code below.

You will beat this level if

1. you claim ownership of the contract
2. you reduce its balance to 0

Things that might help

- How to send ether when interacting with an ABI
- How to send ether outside of the ABI
- Converting to and from wei/ether units (see help() command)
- Fallback methods

### Solidity Code

```solidity
// SPDX-License-Identifier: MIT
pragma solidity ^0.8.0;

contract Fallback {
    mapping(address => uint256) public contributions;
    address public owner;

    constructor() {
        owner = msg.sender;
        contributions[msg.sender] = 1000 * (1 ether);
    }

    modifier onlyOwner() {
        require(msg.sender == owner, "caller is not the owner");
        _;
    }

    function contribute() public payable {
        require(msg.value < 0.001 ether);
        contributions[msg.sender] += msg.value;
        if (contributions[msg.sender] > contributions[owner]) {
            owner = msg.sender;
        }
    }

    function getContribution() public view returns (uint256) {
        return contributions[msg.sender];
    }

    function withdraw() public onlyOwner {
        payable(owner).transfer(address(this).balance);
    }

    receive() external payable {
        require(msg.value > 0 && contributions[msg.sender] > 0);
        owner = msg.sender;
    }
}
```

## Challenge Analysis

To beat this level, we need to **claim ownership of the contract and reduce its balance to zero**. The code can change `owner` in `contribute()` or `receive()`, while `withdraw()` empties the contract's ETH balance.

The hints point to the difference between calling a function through the ABI and sending ETH directly to the contract address. This contract does not declare a `fallback()` function. Sending ETH with no calldata invokes `receive()`.

### 1. you claim ownership of the contract

Let's look at the two functions that can change `owner`.

#### contribute()

```solidity
    function contribute() public payable {
        require(msg.value < 0.001 ether);
        contributions[msg.sender] += msg.value;
        if (contributions[msg.sender] > contributions[owner]) {
            owner = msg.sender;
        }
    }
```

Each call to `contribute()` must send **less than 0.001 ETH**. The ETH sent is added to `contributions[msg.sender]`. If that total exceeds the current owner's recorded contribution, `owner` changes. The condition compares recorded contributions, not addresses or wallet balances.

The constructor sets the initial owner's contribution:

```solidity
    constructor() {
        owner = msg.sender;
        contributions[msg.sender] = 1000 * (1 ether);
    }
```

Here, `1000 ether` is a value recorded in the `contributions` mapping. It does not mean the constructor deposited 1000 ETH into the contract or that the owner's wallet holds that much ETH. Because each `contribute()` call must send less than 0.001 ETH, surpassing this value through `contribute()` alone would take more than a million calls.

Let's look at the other route, `receive()`.

#### receive()

```solidity
    receive() external payable {
        require(msg.value > 0 && contributions[msg.sender] > 0);
        owner = msg.sender;
    }
```

`receive()` sets `owner` to the sender if it receives more than zero ETH and the sender already has a positive recorded contribution in `contributions[msg.sender]`. We can meet those conditions by sending a small amount through `contribute()` first, then sending ETH directly to the contract address.

### 2. you reduce its balance to 0

#### withdraw()

```solidity
    function withdraw() public onlyOwner {
        payable(owner).transfer(address(this).balance);
    }
```

`withdraw()` has an `onlyOwner` restriction, so only the current owner can call it. On success, it sends the contract's entire ETH balance to `owner`, leaving the balance at zero. We can call it after claiming ownership through `receive()`.

## Solution

We'll follow the order from the analysis: `contribute() → receive() → withdraw()`. Enter the commands below in the browser developer tools' `Console`.

### 1. you claim ownership of the contract

First, check your address and the current owner's address.

![Comparing the player address with contract.owner() before claiming ownership](/images/en/ethernaut_fallback/owner-before.png)

`contribute()` requires less than 0.001 ETH per call. Here, I send 0.0001 ETH and check that my recorded contribution is greater than zero.

![The contribute() transaction and the contribution returned by getContribution()](/images/en/ethernaut_fallback/contribution.png)

`help()` lists `sendTransaction({options})`, `player`, `instance`, and `toWei(ether)`, but does not explain the fields in `options`. The [Web3.js v1 documentation under `sendTransaction` → `Parameters` → `transaction object`](https://web3js.readthedocs.io/en/v1.10.0/web3-eth.html#sendtransaction) defines `from`, `to`, and `value` as the sender address, recipient address, and amount in wei.

Now send ETH to the contract address without calling an ABI function. With no calldata, this transaction invokes `receive()`.

![Transaction hash from sending ETH to the instance with sendTransaction](/images/en/ethernaut_fallback/send-ether.png)

Check that `contract.owner()` now matches `player`.

![contract.owner() now matches the player address](/images/en/ethernaut_fallback/owner-after.png)

### 2. you reduce its balance to 0

After claiming ownership, we can call `withdraw()`. Compare the contract balance before and after the call to confirm that it reaches zero.

![Instance balance changing from 0.0002 ETH to zero after withdraw()](/images/en/ethernaut_fallback/withdraw-balance.png)

Once both conditions are met, click `Submit instance` on the challenge page. If the submission succeeds, a level completion message appears in the console.

![Fallback level completion message](/images/en/ethernaut_fallback/level-complete.png)

