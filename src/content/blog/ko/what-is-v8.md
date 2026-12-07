---
title: 'What is V8?'
description: 'JavaScript 코드가 V8에서 Bytecode와 기계어로 실행되는 과정, 객체와 배열의 내부 표현, GC를 살펴봅니다.'
publishDate: 2026-12-02
readingMinutes: 15
tags: [javascript, v8, security]
language: 한국어
comment: false
---

JavaScript에서 `add(10, 20)`은 한 줄이지만 V8 내부에서는 소스를 분석하고 Bytecode를 만든 뒤, 실행 중 얻은 정보를 바탕으로 코드를 다시 컴파일하기도 합니다. 객체와 배열을 어떻게 저장하는지도 이 과정에 영향을 줍니다. 작은 예제를 따라가며 V8이 코드를 실행하고 메모리를 관리하는 방식을 살펴보겠습니다.

## 1. V8 & 실행 환경

먼저 V8이 맡는 일부터 짚어보겠습니다. V8은 Google이 개발한 JavaScript·WebAssembly 엔진입니다. JavaScript 소스를 실행 가능한 형태로 바꾸고, 실행 중 만든 객체의 메모리도 관리합니다. Chrome과 Node.js는 이 엔진을 각자의 프로그램 안에 넣어 씁니다.

![Chrome Renderer Process와 Node.js 프로세스의 API, 두 환경에서 사용하는 V8](/images/ko/what-is-v8/runtime.svg)

Chrome은 주소창과 탭 UI를 다루는 Browser Process, 웹 페이지 내용을 처리하는 Renderer Process 등을 나눠 둡니다. Renderer Process 안에서는 Blink가 DOM과 레이아웃을 다루고, V8이 JavaScript를 실행합니다. 쉽게 말해 Renderer는 웹 페이지가 돌아가는 자리이고 V8은 그 안의 JavaScript 엔진입니다.

Node.js는 별도의 프로세스에서 V8으로 JavaScript를 실행하고, 파일·네트워크 API를 제공합니다. 그래서 Chrome의 `document.querySelector()`와 Node.js의 `process`처럼 코드에서 보이는 기능은 실행 환경에 따라 다릅니다.

## 2. Ignition & Bytecode

가장 단순한 `add` 함수부터 보겠습니다.

~~~js
function add(a, b) {
  return a + b;
}

add(10, 20); // 30
~~~

V8은 소스 텍스트를 토큰으로 나누고 Parser가 문법 구조(AST)를 만듭니다. 실행하지 않을 함수까지 전부 즉시 컴파일하면 시작할 때 시간과 메모리가 들기 때문에, 일부 함수는 먼저 필요한 부분만 검사하고 실제 호출될 때 완전히 파싱합니다.[^1]

실행할 함수의 AST에서는 Bytecode가 만들어집니다. Bytecode는 CPU가 직접 실행하는 기계어가 아니라 V8 내부 명령어입니다. Ignition이 이 명령어를 하나씩 읽고 실행하죠. 우선은 `소스 → AST → Bytecode → Ignition` 순서로 보면 됩니다.[^2]

![add 함수의 소스 코드, Bytecode, 실행 경로](/images/ko/what-is-v8/execution.svg)

Node.js에서도 Bytecode를 볼 수 있습니다. 직접 출력해 보겠습니다. 전체 출력은 길어서 `add` 함수만 남겼습니다.

~~~sh
node --print-bytecode --print-bytecode-filter=add -e "function add(a,b){return a+b}; add(10,20)"
~~~

주소와 메타데이터를 걷어내면 다음 세 명령이 남습니다.

~~~text
Bytecode length: 6
0 : Ldar a1
2 : Add a0, [0]
5 : Return
~~~


한 줄씩 읽어보죠. `a0`와 `a1`은 함수의 인자입니다. `Ldar a1`은 값을 누산기(accumulator)에 넣고, `Add a0, [0]`은 다른 인자와 더합니다. 누산기는 계산 중인 값을 잠시 담는 자리입니다. 마지막 `Return`은 결과를 돌려줍니다.

`Add` 뒤의 `[0]`은 배열의 0번 요소가 아닙니다. 이 연산이 사용할 Type Feedback 슬롯을 가리킵니다. V8은 필요할 때 Feedback Vector를 만들고, `+`나 속성 접근에서 관찰한 값의 종류를 기록합니다. 최적화할 때 이 정보를 참고할 수 있습니다.[^2] V8 버전에 따라 명령 이름과 출력 형식은 달라질 수 있습니다.

![add(10, 20)의 세 Bytecode 명령을 실행할 때 누산기 값이 바뀌는 순서](/images/ko/what-is-v8/bytecode-accumulator.svg)

여기서 `Add`가 하나 보인다고 덧셈이 언제나 같은 기계어 한 줄로 끝나는 것은 아닙니다. 숫자를 더하는지, 문자열을 이어 붙이는지, 객체가 끼어 있는지에 따라 실제 처리 경로가 달라집니다.

## 3. JIT Optimization & Deoptimization

이번에는 `add`에 다른 값을 넣어보겠습니다. 같은 `+`라도 입력에 따라 하는 일이 달라집니다.

~~~js
add(10, 20);     // 30
add('10', '20'); // '1020'
~~~

V8은 실행 속도와 컴파일에 드는 시간을 같이 고려합니다. Sparkplug는 Bytecode를 빠르게 기계어로 옮기지만 Type Feedback에 맞춘 최적화까지 하지는 않습니다.[^2] Maglev와 TurboFan은 실행 중 쌓인 정보를 이용해 자주 쓰는 경로를 최적화합니다.[^2]

| 단계 | 하는 일 |
| --- | --- |
| Ignition | Bytecode를 해석해 실행 |
| Sparkplug | Bytecode를 빠르게 기계어로 변환 |
| Maglev | Type Feedback을 이용해 비교적 빠르게 최적화 |
| TurboFan | 컴파일에 더 시간을 쓰고 깊게 최적화 |

이 순서가 모든 함수에 적용되는 고정 절차는 아닙니다. 짧게 실행되는 함수는 Ignition이나 Sparkplug에서 끝날 수 있고, 오래 반복되는 함수는 더 높은 최적화 단계로 넘어갈 수 있습니다. 어느 단계가 선택되는지는 실행 상황에 따라 달라집니다.

`--trace-opt`를 켜고 숫자 인자로 `add`를 반복 호출해 보겠습니다.

~~~sh
node --trace-opt -e "function add(a,b){return a+b}; for(let i=0;i<100000;i++) add(i,1)"
~~~

Node.js 22.22.3(V8 12.4)에서 실행하면 `add`에 대해 다음 로그가 찍힙니다. 주소와 소요 시간은 생략했습니다.

~~~text
[marking ... <JSFunction add ...> for optimization to TURBOFAN, reason: hot and stable]
[compiling method ... <JSFunction add ...> (target TURBOFAN)]
[completed compiling ... <JSFunction add ...> (target TURBOFAN)]
~~~

`hot and stable`은 반복 실행한 `add`가 최적화 대상으로 선정됐다는 표시입니다. 이 로그에서는 TurboFan이 선택됐습니다. 호출 횟수와 선택되는 최적화 단계는 V8 버전과 실행 상황에 따라 달라집니다.

그럼 예상과 다른 값이 들어오면 어떻게 될까요? 최적화된 코드는 특정 연산에 숫자가 들어온다는 식의 가정에 기대고 있습니다. V8은 그 가정을 실행 중 검사하거나, 관련 정보가 바뀌면 최적화 코드를 무효화합니다. 검사에 실패하면 최적화되지 않은 실행 상태를 복원해 일반적인 경로로 돌아갈 수 있습니다. 이 과정이 Deoptimization입니다.[^2] 최적화가 실패했다는 오류 메시지가 아니라 실행 중 경로를 바꾸는 정상적인 장치인 셈이죠.

![초기 Ignition 실행 뒤 가능한 단계와 최적화 코드의 지속 실행·조건부 Deoptimization 경로](/images/ko/what-is-v8/jit-deopt.svg)

앞의 숫자·문자열 호출은 `+`의 동작 차이를 보여줄 뿐, 그것만으로 실제 Deoptimization이 일어났다고 말할 수는 없습니다.

Type Feedback은 “이 함수의 인자는 항상 숫자”라는 소스 코드의 약속이 아닙니다. 이전 실행에서 관찰한 피연산자의 타입이나 객체의 Map 같은 정보입니다. Maglev나 TurboFan은 이를 보고 빠른 경로를 만들되, 예상이 어긋났을 때 돌아갈 길도 남깁니다.[^2] 최적화 코드를 볼 때는 어떤 가정을 쓰는지, 실행 중 검사하는지 의존성으로 관리하는지, 가정이 깨지면 어디로 돌아가는지를 함께 봐야 합니다.

## 4. Map & Inline Cache

V8에서 말하는 `Map`은 JavaScript의 `new Map()`과 이름이 같아 헷갈리기 쉽습니다. 여기서는 객체가 어떤 속성을 어떤 순서로 갖는지 관리하는 내부 형태 정보를 뜻합니다. Hidden Class라는 이름으로도 자주 나옵니다.[^3]

~~~js
const a = {};
a.name = 'Kim';
a.age = 20;

const b = {};
b.name = 'Lee';
b.age = 25;

const c = {};
c.age = 30;
c.name = 'Park';
~~~

세 객체 모두 마지막에는 `name`과 `age`를 갖습니다. 하지만 속성을 넣은 순서는 다르죠. `a`와 `b`는 같은 Map을 공유할 수 있지만 `c`는 다른 전이 경로를 거칠 수 있습니다.

![속성 추가 순서에 따라 a·b와 c가 도달한 최종 Map](/images/ko/what-is-v8/object-shapes.svg)

그림은 속성 추가 순서와 마지막에 도달한 Map을 비교합니다. 중간 Map 전이 과정은 생략했습니다. 실제 Map에는 필드 표현과 엔진 상태도 영향을 줍니다. 속성 순서를 통일하면 빨라진다고 단정하기 전에 객체의 사용 패턴과 측정 결과를 확인해야 합니다.

정말 같은 Map인지 확인하려면 V8의 실험용 내부 함수 `%HaveSameMap`을 쓸 수 있습니다. 위 객체 생성 코드 뒤에 다음 줄을 붙이고 `node --allow-natives-syntax map-check.js`로 실행해 봤습니다.

~~~js
console.log(%HaveSameMap(a, b), %HaveSameMap(a, c));
// true false
~~~

결과는 `true false`입니다. `a`와 `b`는 같은 Map으로 판정됐고 `c`는 달랐습니다. `%HaveSameMap`은 표준 JavaScript 함수가 아니라 V8 내부 구조를 들여다볼 때만 쓰는 실험용 함수입니다.

### Property Storage

Map은 속성 값 자체를 전부 담는 표가 아닙니다. 속성 이름과 값이 놓인 위치 같은 정보는 Map이 가리키는 DescriptorArray에 있고, 실제 값은 객체 내부의 in-object 필드나 별도의 properties 저장소에 놓일 수 있습니다. 객체 안에 마련된 자리가 모자라면 별도 저장소를 쓰는 식입니다.[^3]

![JSObject에서 Map과 DescriptorArray로 이어지는 메타데이터 경로와 별도로 놓이는 속성 값](/images/ko/what-is-v8/property-storage.svg)

속성을 많이 추가하고 삭제하는 객체에서는 V8이 dictionary 방식의 속성 저장소를 선택할 수도 있습니다. 이 경우 속성 정보도 그 dictionary에 함께 들어갑니다. 배열 인덱스로 접근하는 요소는 이 이름 붙은 속성과 별도의 elements 저장소에서 관리합니다.[^3]

### Inline Cache

Map은 `obj.name` 같은 속성 읽기에서도 등장합니다. V8은 객체의 Map을 보고 `name`이 놓인 위치를 파악할 수 있습니다. 비슷한 형태의 객체가 반복해서 들어온다면, 속성 이름을 매번 처음부터 찾기보다 앞서 본 형태와 위치를 활용할 여지가 생깁니다. Inline Cache(IC)는 이 반복 접근과 관련이 있습니다.

~~~js
function readName(person) {
  return person.name;
}

readName(a);
readName(b);
readName(c);
~~~

![한 readName 위치에서 a의 Map과 name 접근 경로를 기록하고, 같은 Map의 b는 이를 활용할 수 있으며 c에는 다른 경로가 필요한 개념도](/images/ko/what-is-v8/inline-cache.svg)

`readName`은 같은 코드 위치에서 세 번 속성을 읽습니다. `a`와 `b`처럼 같은 Map의 객체가 오면 관찰한 Map과 `name`의 위치를 재사용할 수 있습니다. `c`처럼 다른 Map이 오면 다른 처리 경로가 필요합니다. 한 가지 Map만 관찰한 IC는 *monomorphic*, 소수의 서로 다른 Map을 관찰한 IC는 *polymorphic*입니다. 더 많은 Map을 만나면 *megamorphic* 상태가 될 수 있습니다. 이는 JavaScript 값의 `typeof`가 아니라, 그 속성 접근 위치에서 관찰한 객체 형태를 가리키는 말입니다.[^4]

## 5. 배열 & ElementsKind

이번에는 배열을 보겠습니다. 배열도 Map을 가집니다. 그 Map에는 인덱스로 접근하는 요소의 종류를 나타내는 `ElementsKind`가 기록됩니다. V8은 값의 종류와 빈 칸의 유무에 따라 저장 방식을 고릅니다. 아래 배열에 값을 하나씩 추가하면 요소 종류가 점점 일반적인 쪽으로 바뀝니다.[^5]

~~~js
const values = [1, 2, 3]; // 작은 정수: PACKED_SMI_ELEMENTS
values.push(4.5);         // 실수 포함: PACKED_DOUBLE_ELEMENTS
values.push({ n: 6 });    // 객체 포함: PACKED_ELEMENTS
values[10] = 7;           // 중간에 빈 칸: HOLEY_ELEMENTS
~~~

![배열에 실수와 객체, 빈 칸이 추가될 때 ElementsKind가 바뀌는 순서](/images/ko/what-is-v8/elements-kind.svg)

`SMI`는 V8에서 작은 정수를 표현하는 방식입니다. 이 배열은 실수가 들어오면 `PACKED_DOUBLE_ELEMENTS`, 객체가 들어오면 `PACKED_ELEMENTS` 쪽으로 바뀝니다. 나중에 객체를 지운다고 곧바로 이전의 SMI 배열로 돌아가지는 않습니다. V8이 관찰한 더 일반적인 요소 종류를 유지하는 경우가 보통입니다.[^5]

`PACKED`는 인덱스 사이에 빈 칸이 없고, `HOLEY`는 빈 칸이 생겼다는 뜻입니다. 빈 칸은 `undefined`를 넣은 자리와도 다릅니다. 빈 칸을 읽을 때는 같은 인덱스의 속성이 prototype chain에 있는지도 확인해야 할 수 있어, V8은 두 경우를 구분합니다.[^5]

~~~js
0 in [undefined]; // true: 0번 자리에 값이 있다
0 in Array(1);    // false: 0번 자리가 비어 있다
~~~

배열 요소를 읽는 최적화 코드라면 “숫자가 연속으로 들어 있는 배열”이라는 가정에 맞는 경로를 사용할 수 있습니다. 객체가 들어오거나 빈 칸이 생기면 그 예상도 달라집니다. 아주 듬성듬성한 배열은 인덱스만큼 큰 저장소를 만드는 대신 dictionary 방식의 elements 저장소를 쓸 수도 있습니다.[^3]

Map과 ElementsKind는 V8이 **같은 JavaScript 접근식을 어떤 내부 표현에 맞춰 실행할지** 판단할 때 쓰는 정보입니다. 위 주석은 개념을 보여주는 예시이고, 실제 ElementsKind는 V8 버전과 배열 생성 방식에 따라 확인해야 합니다.

## 6. 객체 참조 & GC

메모리 쪽도 잠깐 보겠습니다. 객체를 가리키던 변수를 `null`로 바꾸면 이전 객체는 바로 사라질까요?

~~~js
let profile = { name: 'Kim' };
profile = null;
~~~

`profile`을 통한 참조는 끊깁니다. 하지만 다른 곳에서 같은 객체를 가리킨다면 여전히 접근할 수 있습니다. Garbage Collector(GC)는 실행 스택과 전역 객체 같은 출발점(root)에서 참조를 따라가며 도달 가능한 객체를 찾습니다. 도달할 수 없는 객체의 메모리는 나중에 회수할 수 있습니다. `null`을 대입한 순간 바로 회수되는 것은 아닙니다.[^6]

![profile 변수가 객체를 가리킬 때와 null 대입 후의 참조](/images/ko/what-is-v8/gc-reachability.svg)

이번에는 같은 객체를 참조하는 곳을 하나 더 남겨보겠습니다.

~~~js
const saved = [];
let profile = { name: 'Kim' };
saved.push(profile);
profile = null;

console.log(saved[0].name); // 'Kim'
~~~

`saved[0]`이 남아 있으니 `profile`에 `null`을 넣어도 객체에는 접근할 수 있습니다.

### Young & Old Generation

V8은 힙을 젊은 세대(Young Generation)와 오래된 세대(Old Generation)로 나눕니다. 새 객체는 보통 젊은 세대에 놓이고, GC를 거쳐 살아남은 객체는 이후 오래된 세대로 옮겨질 수 있습니다. 자주 생겼다가 금방 사라지는 객체를 작은 영역에서 먼저 처리하려는 방식입니다.[^6]

Minor GC는 주로 젊은 세대를 수집하고, Major GC는 힙 전체를 대상으로 도달 가능한 객체를 표시한 뒤 남은 메모리를 회수합니다. 필요하면 살아남은 객체를 옮겨 빈 공간을 정리하기도 합니다. V8의 Orinoco GC는 이 작업의 일부를 병렬 또는 동시 방식으로 처리해 JavaScript 실행이 멈추는 시간을 줄입니다.[^6]

![새 객체가 Young Generation에 놓이고 살아남으면 Old Generation으로 옮겨질 수 있는 흐름](/images/ko/what-is-v8/gc-generations.svg)

## 7. Timer & Event Loop

~~~js
console.log('A');
setTimeout(() => console.log('B'), 0);
console.log('C');

// A, C, B
~~~

V8은 `setTimeout`을 호출하는 JavaScript 코드를 실행합니다. 하지만 타이머를 관리하고 콜백을 언제 실행할지 정하는 일은 호스트의 이벤트 루프와 연결됩니다. Node.js에서는 libuv도 함께 봐야 하죠. `0`밀리초를 지정해도 실행 중인 동기 코드 사이에 콜백이 끼어들지 않으므로 출력은 `A, C, B` 순서입니다.

![동기 코드의 A·C 출력과 호스트 타이머가 준비된 뒤 실행되는 B 콜백](/images/ko/what-is-v8/event-loop.svg)

## 8. Type Confusion

여기까지 나온 Bytecode, Type Feedback, Map, ElementsKind는 실행 속도를 높이는 데 쓰입니다. 보안 분석에서는 엔진이 가진 정보가 **실제 값과 계속 일치하는지**를 봐야 합니다. 특히 최적화된 기계어는 특정 Map과 필드 표현을 전제로 만들어질 수 있습니다.

### 일반적인 타입 변경

~~~js
function readX(obj) {
  return obj.x;
}

const item = { x: 1.5 };
readX(item);       // 1.5
item.x = 'hello';
readX(item);       // 'hello'
~~~

위 코드에는 취약점이 없습니다. `x`에 숫자를 넣었다가 문자열을 넣어도 JavaScript 규칙대로 결과가 나옵니다. V8이 숫자에 맞춰 코드를 최적화해 두었다면, 새 값에 맞게 Map이나 필드 정보를 갱신하고 필요하면 기존 최적화 코드를 무효화하거나 느린 경로로 돌아가야 합니다. 어느 경로를 택하는지는 엔진 상태에 따라 다릅니다. 이 예시는 엔진이 정상적으로 처리해야 하는 타입 변화입니다.

### 필드 표현 불일치

그럼 어디서 문제가 생길까요? 객체의 필드 `x`가 `Double` 형식일 때 엔진은 숫자를 위한 저장·읽기 경로를 만들 수 있습니다. 나중에 그 필드가 다른 형식의 값을 담게 되면, 이전 형식을 믿고 있는 코드에도 그 변화를 알려야 합니다. V8의 `Tagged`는 작은 정수나 힙 객체 참조 등을 구분해 다루는 내부 값 표현입니다. 같은 JavaScript 속성이라도 `Double`로 읽을 때와 `Tagged`로 읽을 때 엔진이 해석하는 방식은 다릅니다.

![필드 표현이 바뀐 뒤의 정상 처리와 오래된 최적화 코드가 남은 경우](/images/ko/what-is-v8/type-confusion.svg)

Map 검사에 실패하면 해당 실행을 Deoptimization으로 되돌릴 수 있습니다. Map이나 필드 표현에 걸린 의존성이 바뀌어 기존 최적화 코드를 무효화할 수도 있습니다. 문제는 이런 검사나 무효화가 빠져, 옛 표현을 전제로 만든 코드가 계속 실행될 때입니다. 실제 필드는 `Tagged`인데 그 코드를 따라 `Double`로 읽으면 값을 잘못 해석합니다. 이런 상태가 Type Confusion입니다.[^7]

## 참고 자료

[^1]: [V8 Preparser](https://v8.dev/blog/preparser).
[^2]: [V8 Maglev: 실행 계층과 최적화](https://v8.dev/blog/maglev).
[^3]: [V8 Fast properties: 객체 형태와 저장소](https://v8.dev/blog/fast-properties).
[^4]: [V8 Hidden Classes and Inline Caches](https://chromium.googlesource.com/v8/v8/+/refs/heads/main/docs/runtime/hidden-classes-and-ics.md).
[^5]: [V8 Elements kinds](https://v8.dev/blog/elements-kinds).
[^6]: [V8 Orinoco GC](https://v8.dev/blog/trash-talk).
[^7]: [Project Zero의 CVE-2020-16009 분석](https://googleprojectzero.github.io/0days-in-the-wild/0day-RCAs/2020/CVE-2020-16009.html).
