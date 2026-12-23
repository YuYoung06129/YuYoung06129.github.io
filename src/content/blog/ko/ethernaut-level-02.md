---
title: 'Ethernaut: Fallout'
description: 'Ethernaut Web3 Wargame - Level 02: Fallout'
publishDate: 2026-12-23
readingMinutes: 10
tags: [web3, ethernaut, javascript, solidity]
language: 한국어
draft: false
comment: false
---

안녕하세요, 이번엔 `Level 2 Fallout` 문제를 풀어보겠습니다.

## 문제 지문

<img src="/images/ko/ethernaut_fallout/fallout.svg" alt="Fallout 레벨 그림" width="493" height="299" />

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

## 문제 분석

이번 문제의 목표는 컨트랙트의 소유권을 가져오는 것입니다.

앞서 푼 [Ethernaut: Fallback](/ko/blog/ethernaut-level-01/)은 소유권 획득과 컨트랙트 잔액 0, 두 조건을 모두 만족해야 했지만, 이번 문제는 `owner`를 제 주소로 바꾸면 되는 문제입니다.

문제 지문에 `Solidity Remix IDE`가 나옵니다.

[Remix IDE](https://app.remix.live)는 브라우저에서 Solidity를 이용하여 스마트 컨트랙트를 개발하도록 도와주는 IDE입니다. (사실 이번 문제에서는 필요없습니다.)

실제 생성자가 없어 배포 직후 `owner`에는 주소의 기본값인 `0x0000000000000000000000000000000000000000`이 들어갑니다. 인스턴스를 발급받고 확인한 결과도 같습니다.

![인스턴스 발급 직후 contract.owner()에 표시된 영 주소](/images/ko/ethernaut_fallout/owner-before.png)

그리고 `player`는 제 지갑 주소입니다.

![player 명령어로 확인한 지갑 주소](/images/ko/ethernaut_fallout/player-address.png)


### Fal1out()?

문제명과 컨트랙트 이름은 `Fallout`인데, 함수를 살펴보니 이름이 거의 같은 `Fal1out()`이 있습니다.

두 번째 `l` 자리에 숫자 `1`이 들어가 있습니다.

```solidity
    /* constructor */
    function Fal1out() public payable {
        owner = msg.sender;
        allocations[owner] = msg.value;
    }
```

주석으로 `/* constructor */`라고 적혀있습니다.

`Fal1out()`은 실제 생성자가 아니라 배포 후에도 **누구나 호출할 수 있는** `public payable` 함수입니다.

함수 안에서 `owner`를 호출한 사람의 주소인 `msg.sender`로 바꾸고 있습니다.

## 문제 풀이

`Fal1out()`에는 `onlyOwner` 같은 접근 제한이 없어 누구나 여러 번 호출할 수 있습니다.

개발자 도구에서 `await contract.Fal1out()`을 호출하면 `owner = msg.sender`가 실행되어 소유자가 제 지갑 주소로 바뀝니다.

`payable` 함수지만 보낸 금액을 검사하지 않으므로 ETH를 함께 보낼 필요도 없습니다.

호출 후 `contract.owner()`와 `player`가 같은지 확인합니다.

![Fal1out() 호출 후 contract.owner()와 player가 일치하는 결과](/images/ko/ethernaut_fallout/owner-after.png)

이 문제는 `owner`가 제 주소로만 되면 되는 문제입니다.

그래서 `owner`가 제 주소로 바뀐 것을 확인한 뒤 인스턴스 제출하여 클리어했습니다.

![Fallout 레벨 완료 메시지](/images/ko/ethernaut_fallout/level-complete.png)
