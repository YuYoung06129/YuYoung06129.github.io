---
title: 'Ethernaut: Hello Ethernaut'
description: 'Ethernaut Web3 Wargame - Level 00: Hello Ethernaut'
publishDate: 2026-12-21
readingMinutes: 20
tags: [web3, ethernaut, javascript, solidity]
language: 한국어
draft: false
comment: false
---

안녕하세요, 이번에는 Web3 Wargame인 Ethernaut의 첫 문제 **Hello Ethernaut**을 풀어보겠습니다.

저도 아직 배우는 입장이라 틀린 내용이 있다면 편하게 연락주세요! 😊

## 문제 지문

<img src="/images/ko/ethernaut_hello_ethernaut/hello-ethernaut.svg" alt="Hello Ethernaut" width="493" height="299" />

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

## 문제 분석

문제 지문은 게임을 시작하는 방법을 순서대로 알려줍니다. 지갑과 콘솔을 준비한 뒤, 컨트랙트에서 주는 힌트를 따라가면 됩니다.

### 1. Set up MetaMask

먼저 MetaMask를 설치하고 지갑을 연결합니다. 사용할 테스트넷도 선택해줍니다.

### 2. Open the browser's console

`F12`를 눌러 개발자 도구를 열고 `Console` 탭으로 이동합니다.

여기서 `player`를 입력하면 제 지갑 주소가 출력됩니다.

![player 명령어로 확인한 지갑 주소](/images/ko/ethernaut_hello_ethernaut/player-address.png)

### 3. Use the console helpers

`getBalance(player)`를 입력하면 지갑 잔액을 확인할 수 있습니다. 결과가 Promise로 나오면 펼쳐서 값을 보면 됩니다.

![getBalance 명령어로 확인한 지갑 잔액](/images/ko/ethernaut_hello_ethernaut/player-balance.png)

`help()`를 입력하면 게임에서 사용할 수 있는 명령어 목록도 볼 수 있습니다.

![help 명령어로 확인한 콘솔 명령어 목록](/images/ko/ethernaut_hello_ethernaut/console-help.png)

### 4. The ethernaut contract

콘솔에 `ethernaut`을 입력하고 객체를 펼쳐봅니다. `owner`, `createLevelInstance`, `submitLevelInstance` 같은 함수가 보입니다.

![ethernaut 컨트랙트 객체와 함수 목록](/images/ko/ethernaut_hello_ethernaut/ethernaut-contract.png)

### 5. Interact with the ABI

앞에서 본 `owner` 함수를 호출해보겠습니다. `ethernaut.owner()`를 입력하면 컨트랙트의 소유자 주소가 반환됩니다.

![ethernaut.owner 호출 결과](/images/ko/ethernaut_hello_ethernaut/ethernaut-owner.png)

### 6. Get test ether

인스턴스를 만들고 트랜잭션을 보내려면 테스트 ETH가 필요합니다. 앞에서 확인한 잔액이 부족하다면 테스트넷 faucet에서 받으면 됩니다.

저는 [Sepolia Faucet](https://sepolia-faucet.pk910.de)에 지갑 주소를 넣고 `Start Mining`을 눌러 테스트 ETH를 받았습니다.

### 7. Getting a level instance

문제 화면에서 `Get New Instance`를 누르고 MetaMask에서 트랜잭션을 승인합니다. 그러면 이번 문제에서 사용할 컨트랙트 인스턴스가 만들어집니다.

### 8. Inspecting the contract

생성된 인스턴스의 `contract.abi`를 확인해봅니다. `info`, `info1`, `authenticate`, `password`처럼 호출할 수 있는 함수가 나옵니다.

![contract.abi에 표시된 인스턴스 함수 목록](/images/ko/ethernaut_hello_ethernaut/instance-abi.png)

### 9. Interact with the contract to complete the level

우선 `contract.info()`를 호출해봅니다. 결과에 `info1()`에서 필요한 정보를 찾으라는 힌트가 나옵니다.

![contract.info 호출 결과와 info1 힌트](/images/ko/ethernaut_hello_ethernaut/info.png)

## 문제 풀이

9번에서 나온 힌트대로 `contract.info1()`을 입력해보겠습니다. 이번에는 `"hello"`를 넣어 `info2()`를 호출하라고 합니다.

![contract.info1 호출 결과와 hello 인자 힌트](/images/ko/ethernaut_hello_ethernaut/info1.png)

`contract.info2("hello")`를 입력하니, 다음에 호출할 `info` 함수의 번호가 `infoNum`에 있다고 합니다.

![contract.info2 호출 결과와 infoNum 힌트](/images/ko/ethernaut_hello_ethernaut/info2.png)

`contract.infoNum()`을 호출하면 `42`가 나옵니다. 다음 함수는 `info42()`인 것 같습니다.

![contract.infoNum 호출 결과로 나온 42](/images/ko/ethernaut_hello_ethernaut/info-num.png)

`contract.info42()`를 호출하니 `theMethodName`이 다음 함수의 이름이라고 알려줍니다.

![contract.info42 호출 결과와 theMethodName 힌트](/images/ko/ethernaut_hello_ethernaut/info42.png)

`contract.theMethodName()`을 호출하면 `method7123949`라는 이름이 나옵니다.

![contract.theMethodName 호출 결과로 나온 함수 이름](/images/ko/ethernaut_hello_ethernaut/method-name.png)

이제 `contract.method7123949()`를 호출해봅니다. 비밀번호를 알면 `authenticate()`에 넣으라는 힌트가 나옵니다.

![contract.method7123949 호출 결과와 authenticate 힌트](/images/ko/ethernaut_hello_ethernaut/method7123949.png)

인자 없이 `contract.authenticate()`를 호출해보니 인자가 하나 필요하다는 오류가 납니다.

![인자 없이 authenticate를 호출했을 때 발생한 오류](/images/ko/ethernaut_hello_ethernaut/authenticate-argument-error.png)

ABI에서 봤던 `password` 함수를 호출해보겠습니다. `contract.password()`의 결과는 `ethernaut0`입니다.

![contract.password 호출 결과로 나온 비밀번호](/images/ko/ethernaut_hello_ethernaut/password.png)

이제 `contract.authenticate("ethernaut0")`를 호출하고 MetaMask에서 트랜잭션을 승인하면 됩니다. 그다음 문제 화면에서 인스턴스를 제출합니다.

### 인스턴스 제출 오류

인스턴스를 제출할 때 아래 오류가 떴습니다. 메시지에는 가스 양을 확인하라고 나옵니다.

![인스턴스 트랜잭션 오류 메시지](/images/ko/ethernaut_hello_ethernaut/instance-error.png)

MetaMask의 트랜잭션 요청 창에서 `고급 세부 정보 표시`를 누릅니다.

![MetaMask의 고급 세부 정보 표시 버튼](/images/ko/ethernaut_hello_ethernaut/metamask-advanced-details.png)

저는 가스 한도를 화면처럼 5,000,000으로 높여 저장한 뒤 `컨펌`을 눌렀습니다.

![MetaMask에서 가스 한도 수정](/images/ko/ethernaut_hello_ethernaut/metamask-gas-limit.png)

그러자 콘솔에 레벨을 완료했다는 메시지가 나왔습니다.

![Hello Ethernaut 레벨 완료 메시지](/images/ko/ethernaut_hello_ethernaut/level-complete.png)

이렇게 Level 0인 **Hello Ethernaut**을 풀어봤습니다.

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
