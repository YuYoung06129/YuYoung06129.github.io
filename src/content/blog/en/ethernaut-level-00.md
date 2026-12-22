---
title: 'Ethernaut: Hello Ethernaut'
description: 'Ethernaut Web3 Wargame - Level 00: Hello Ethernaut'
publishDate: 2026-12-21
readingMinutes: 20
tags: [web3, ethernaut, javascript, solidity]
language: English
draft: false
comment: false
---

Hi, this time I'll work through **Hello Ethernaut**, the first challenge in Ethernaut, a Web3 wargame.

I'm still learning, so if you spot anything I've gotten wrong, feel free to reach out! 😊

## Challenge Description

<img src="/images/en/ethernaut_hello_ethernaut/hello-ethernaut.svg" alt="Hello Ethernaut" width="493" height="299" />

This level walks you through the very basics of how to play the game.


### 1. Set up MetaMask
If you don't have it already, install the MetaMask browser extension (in Chrome, Firefox, Brave or Opera on your desktop machine). Set up the extension's wallet and use the network selector to point to the preferred network in the top left of the extension's interface. Alternatively you can use the UI button to switch between networks. If you select an unsupported network, the game will notify you and bring you to the default Sepolia testnet.

### 2. Open the browser's console
Open your browser's console: `Tools > Developer Tools`.

You should see a few messages from the game. One of them should state your player's address. This will be important during the game! You can always see your player address by entering the following command:

`player`

Keep an eye out for warnings and errors, since they could provide important information during gameplay.

### 3. Use the console helpers
You can also see your current ether balance by typing:

`getBalance(player)`

NOTE: Expand the promise to see the actual value, even if it reads "pending". If you're using Chrome v62, you can use `await getBalance(player`) for a cleaner console experience.
Great! To see what other utility functions you have in the console type:

`help()`

These will be super handy during gameplay.

### 4. The ethernaut contract
Enter the following command in the console:

`ethernaut`

This is the game's main smart contract. You don't need to interact with it directly through the console (as this app will do that for you) but you can if you want to. Playing around with this object now is a great way to learn how to interact with the other smart contracts of the game.

Go ahead and expand the ethernaut object to see what's inside.

### 5. Interact with the ABI
`ethernaut` is a `TruffleContract` object that wraps the `Ethernaut.sol` contract that has been deployed to the blockchain.

Among other things, the contract's ABI exposes all of `Ethernaut.sol`'s public methods, such as `owner`. Type the following command for example:

`ethernaut.owner()` or `await ethernaut.owner()` if you're using Chrome v62.

You can see who the owner of the ethernaut contract is.

### 6. Get test ether
To play the game, you will need test ether. The easiest way to get some testnet ether is via a valid faucet for your chosen network.

Once you see some coins in your balance, move on to the next step.

### 7. Getting a level instance
When playing a level, you don't interact directly with the ethernaut contract. Instead, you ask it to generate a level instance for you. To do so, click the "Get New Instance" button at the bottom of the page. Go do it now and come back!

You should be prompted by MetaMask to authorize the transaction. Do so, and you should see some messages in the console. Note that this is deploying a new contract in the blockchain and might take a few seconds, so please be patient when requesting new level instances!

### 8. Inspecting the contract
Just as you did with the ethernaut contract, you can inspect this contract's ABI through the console using the `contract` variable.

### 9. Interact with the contract to complete the level
Look into the level's info method `contract.info()` or `await contract.info()` if you're using Chrome v62. You should have all you need to complete the level within the contract. When you know you have completed the level, submit the contract using the submit button at the bottom of the page. This sends your instance back to the ethernaut, which will determine if you have completed it.

Tip: don't forget that you can always look in the contract's ABI!

## Challenge Analysis

The challenge description walks us through how to get started, step by step. After setting up a wallet and opening the console, we can follow the hints returned by the contract.

### 1. Set up MetaMask

First, install MetaMask and connect your wallet. Then select the test network you'll use.

### 2. Open the browser's console

Press `F12` to open Developer Tools and go to the `Console` tab.

Entering `player` here prints my wallet address.

![Wallet address returned by player](/images/en/ethernaut_hello_ethernaut/player-address.png)

### 3. Use the console helpers

`getBalance(player)` shows the wallet balance. If the result is a Promise, expand it to see the value.

![Wallet balance returned by getBalance](/images/en/ethernaut_hello_ethernaut/player-balance.png)

Entering `help()` shows the commands available in the game.

![Console commands listed by help](/images/en/ethernaut_hello_ethernaut/console-help.png)

### 4. The ethernaut contract

Enter `ethernaut` in the console and expand the object. You can see functions such as `owner`, `createLevelInstance`, and `submitLevelInstance`.

![Ethernaut contract object and its functions](/images/en/ethernaut_hello_ethernaut/ethernaut-contract.png)

### 5. Interact with the ABI

Let's call the `owner` function we just saw. Entering `ethernaut.owner()` returns the contract owner's address.

![Address returned by ethernaut.owner](/images/en/ethernaut_hello_ethernaut/ethernaut-owner.png)

### 6. Get test ether

We need test ETH to create an instance and send transactions. If the balance we checked earlier is too low, we can get some from a testnet faucet.

I entered my wallet address on [Sepolia Faucet](https://sepolia-faucet.pk910.de) and clicked `Start Mining` to get test ETH.

### 7. Getting a level instance

Click `Get New Instance` on the challenge page and approve the transaction in MetaMask. This creates a contract instance for this challenge.

### 8. Inspecting the contract

Let's inspect the new instance's `contract.abi`. It lists callable functions such as `info`, `info1`, `authenticate`, and `password`.

![Functions listed in contract.abi](/images/en/ethernaut_hello_ethernaut/instance-abi.png)

### 9. Interact with the contract to complete the level

First, call `contract.info()`. The result hints that we can find what we need in `info1()`.

![contract.info result pointing to info1](/images/en/ethernaut_hello_ethernaut/info.png)

## Solution

Following the hint from step 9, let's call `contract.info1()`. This time it tells us to call `info2()` with `"hello"` as the argument.

![contract.info1 result asking for hello](/images/en/ethernaut_hello_ethernaut/info1.png)

`contract.info2("hello")` tells us that `infoNum` holds the number of the next `info` function to call.

![contract.info2 result pointing to infoNum](/images/en/ethernaut_hello_ethernaut/info2.png)

`contract.infoNum()` returns `42`. It looks like `info42()` is next.

![contract.infoNum result showing 42](/images/en/ethernaut_hello_ethernaut/info-num.png)

`contract.info42()` tells us that `theMethodName` holds the name of the next function.

![contract.info42 result pointing to theMethodName](/images/en/ethernaut_hello_ethernaut/info42.png)

`contract.theMethodName()` returns the name `method7123949`.

![contract.theMethodName result showing the next method name](/images/en/ethernaut_hello_ethernaut/method-name.png)

Now let's call `contract.method7123949()`. It hints that we should pass the password to `authenticate()`.

![contract.method7123949 result pointing to authenticate](/images/en/ethernaut_hello_ethernaut/method7123949.png)

Calling `contract.authenticate()` without an argument produces an error: the function expects one argument.

![Error when authenticate is called without an argument](/images/en/ethernaut_hello_ethernaut/authenticate-argument-error.png)

Let's call the `password` function we saw in the ABI. `contract.password()` returns `ethernaut0`.

![Password returned by contract.password](/images/en/ethernaut_hello_ethernaut/password.png)

Now call `contract.authenticate("ethernaut0")` and approve the transaction in MetaMask. Then submit the instance on the challenge page.

### Instance Submission Error

While submitting the instance, I got the error below. The message says to check the gas amount.

![Error while submitting the level instance](/images/en/ethernaut_hello_ethernaut/instance-error.png)

In MetaMask's transaction request, click `Show advanced details`.

![Show advanced details button in MetaMask](/images/en/ethernaut_hello_ethernaut/metamask-advanced-details.png)

I raised the gas limit to 5,000,000 as shown, saved it, and clicked `Confirm`.

![Editing the gas limit in MetaMask](/images/en/ethernaut_hello_ethernaut/metamask-gas-limit.png)

The console then displayed a message confirming that the level was complete.

![Hello Ethernaut level completion message](/images/en/ethernaut_hello_ethernaut/level-complete.png)

That's how I completed Level 0, **Hello Ethernaut**.

## Solidity Code

```solidity
// SPDX-License-Identifier: MIT
pragma solidity ^0.8.0;

contract Instance {
    string public password;
    uint8 public infoNum = 42;
    string public theMethodName = "The method name is method7123949.";
    bool private cleared = false;

    // constructor
    constructor(string memory _password) {
        password = _password;
    }

    function info() public pure returns (string memory) {
        return "You will find what you need in info1().";
    }

    function info1() public pure returns (string memory) {
        return 'Try info2(), but with "hello" as a parameter.';
    }

    function info2(string memory param) public pure returns (string memory) {
        if (keccak256(abi.encodePacked(param)) == keccak256(abi.encodePacked("hello"))) {
            return "The property infoNum holds the number of the next info method to call.";
        }
        return "Wrong parameter.";
    }

    function info42() public pure returns (string memory) {
        return "theMethodName is the name of the next method.";
    }

    function method7123949() public pure returns (string memory) {
        return "If you know the password, submit it to authenticate().";
    }

    function authenticate(string memory passkey) public {
        if (keccak256(abi.encodePacked(passkey)) == keccak256(abi.encodePacked(password))) {
            cleared = true;
        }
    }

    function getCleared() public view returns (bool) {
        return cleared;
    }
}
```
