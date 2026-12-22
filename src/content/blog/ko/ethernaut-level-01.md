---
title: 'Ethernaut: Fallback'
description: 'Ethernaut Web3 Wargame - Level 01: Fallback'
publishDate: 2026-12-22
readingMinutes: 30
tags: [web3, ethernaut, javascript, solidity]
language: 한국어
draft: false
comment: false
---

안녕하세요, [Ethernaut: Hello Ethernaut](/ko/blog/ethernaut-level-00/)에 이어 두 번째 문제인 **Fallback**을 풀어보겠습니다.

## 문제 지문

<img src="/images/ko/ethernaut_fallback/fallback.svg" alt="Fallback 레벨 그림" width="493" height="299" />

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

## 문제 분석

이번 레벨은 **컨트랙트의 소유권을 가져오고, 컨트랙트 잔액을 0으로 만드는 두 조건을 모두** 만족해야 합니다. 코드에서 `owner`가 바뀌는 곳은 `contribute()`와 `receive()`이고, 잔액을 비우는 함수는 `withdraw()`입니다.

지문의 힌트는 ABI 함수 호출과 컨트랙트 주소로 직접 ETH를 보내는 방법을 구분하라는 뜻입니다. 이 코드에는 `fallback()` 선언이 없습니다. 데이터 없이 ETH를 직접 보내면 `receive()`가 실행됩니다.

### 1. you claim ownership of the contract

`owner`를 바꾸는 두 함수를 차례로 살펴보겠습니다.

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

`contribute()`에 보내는 금액은 **0.001 ETH 미만**이어야 합니다. 보낸 ETH는 `contributions[msg.sender]`에 누적되고, 이 누적 기여액이 현재 소유자의 기여액보다 크면 `owner`가 바뀝니다. 주소나 지갑 잔액을 비교하는 코드는 아닙니다.

생성자에서 현재 소유자의 기여액을 먼저 설정합니다.

```solidity
    constructor() {
        owner = msg.sender;
        contributions[msg.sender] = 1000 * (1 ether);
    }

```

여기서 `1000 ether`는 `contributions` 매핑에 기록한 값입니다. 생성자가 컨트랙트에 1000 ETH를 입금하거나, 소유자의 실제 지갑에 그만큼 ETH가 있다는 뜻은 아닙니다. `contribute()`만으로 이 값을 넘기려면 0.001 ETH보다 적은 금액을 100만 번 넘게 보내야 합니다.

다른 경로인 `receive()`를 보겠습니다.

#### receive()

```solidity
    receive() external payable {
        require(msg.value > 0 && contributions[msg.sender] > 0);
        owner = msg.sender;
    }
```

`receive()`는 받은 ETH가 0보다 크고, **보낸 주소의 누적 기여액**인 `contributions[msg.sender]`가 0보다 클 때 `owner`를 보낸 주소로 바꿉니다. 먼저 `contribute()`로 0보다 큰 소액을 보내 기여액을 만든 뒤, 컨트랙트 주소로 ETH를 직접 보내면 이 조건을 만족할 수 있습니다.

### 2. you reduce its balance to 0

#### withdraw()

```solidity
    function withdraw() public onlyOwner {
        payable(owner).transfer(address(this).balance);
    }
```

`withdraw()`에는 `onlyOwner` 제한이 있어 현재 소유자만 호출할 수 있습니다. 호출에 성공하면 컨트랙트의 ETH 잔액 전부를 `owner`에게 보내므로, 잔액이 0이 됩니다. 앞에서 `receive()`로 소유권을 가져온 다음 호출하면 됩니다.

## 문제 풀이

분석한 순서대로 `contribute() → receive() → withdraw()`를 진행합니다. 브라우저 개발자 도구의 `Console`에서 아래 명령을 입력합니다.

### 1. you claim ownership of the contract

먼저 내 주소와 현재 소유자 주소를 확인합니다.

![player 주소와 변경 전 contract.owner() 주소 비교](/images/ko/ethernaut_fallback/owner-before.png)

`contribute()`는 한 번에 0.001 ETH 미만을 받아야 합니다. 여기서는 0.0001 ETH를 보내고, 내 기여액이 0보다 커졌는지 확인합니다.

![contribute() 호출 결과와 getContribution()으로 확인한 기여액](/images/ko/ethernaut_fallback/contribution.png)

`help()`에는 `sendTransaction({options})`, `player`, `instance`, `toWei(ether)`가 나오지만 `options`의 필드는 따로 설명하지 않습니다. `from`, `to`, `value`는 [Web3.js v1 문서의 `sendTransaction` → `Parameters` → `transaction object`](https://web3js.readthedocs.io/en/v1.10.0/web3-eth.html#sendtransaction)에 정의되어 있습니다. 각각 보내는 주소, 받는 주소, 보낼 금액(wei)입니다.

이제 ABI 함수를 호출하지 않고 컨트랙트 주소로 ETH를 보냅니다. 데이터 없이 보내는 이 트랜잭션이 `receive()`를 실행합니다.

![sendTransaction으로 인스턴스에 ETH를 전송한 트랜잭션 해시](/images/ko/ethernaut_fallback/send-ether.png)

`contract.owner()`의 결과가 `player`와 같아졌는지 확인합니다.

![contract.owner()가 player 주소로 바뀐 결과](/images/ko/ethernaut_fallback/owner-after.png)

### 2. you reduce its balance to 0

소유권을 가져왔다면 `withdraw()`를 호출할 수 있습니다. 호출 전후의 컨트랙트 잔액을 비교해 0이 되었는지 확인합니다.

![withdraw() 호출 전후 0.0002 ETH에서 0으로 바뀐 인스턴스 잔액](/images/ko/ethernaut_fallback/withdraw-balance.png)

두 조건을 확인한 뒤 문제 화면에서 `Submit instance`를 클릭하면 됩니다. 제출에 성공하면 콘솔에 레벨 완료 메시지가 표시됩니다.

![Fallback 레벨 완료 메시지](/images/ko/ethernaut_fallback/level-complete.png)
