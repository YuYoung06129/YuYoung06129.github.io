---
title: 'Inside the V8 Heap'
description: '객체 하나에 속성을 추가하며 DebugPrint 출력의 Map, properties, elements가 어떻게 바뀌는지 따라갑니다.'
publishDate: 2026-12-08
readingMinutes: 19
tags: [javascript, v8, security]
language: 한국어
draft: false
comment: false
---

`const o = { name: 'Kim', age: 20 }`에 `city`를 추가하고 `o[0] = 7`을 실행했습니다. JavaScript에서는 같은 객체에 값을 두 개 더 넣은 것처럼 보이지만 `%DebugPrint`에는 서로 다른 저장소가 등장합니다. `name`과 `age`는 객체 본체에 남고 `city`는 `properties`, 숫자 인덱스 0은 `elements`에 놓입니다.

여기서 객체 본체는 `JSObject` 안의 필드 자리입니다. `properties`와 `elements`는 본체 안에 있으며 바깥쪽 저장소를 가리키는 참조 필드입니다.

1-day 분석글에서 `Map`이나 `elements`를 만났을 때 출력의 어느 줄을 봐야 하는지 알고 싶었습니다. 그래서 작은 객체 하나를 세 번 출력하고 달라진 주소만 따라가 봤습니다. 앞의 [What is V8?](/ko/blog/what-is-v8/)에서 다룬 Map과 [What is V8 Sandbox?](/ko/blog/what-is-v8-sandbox/)에서 다룬 포인터 범위도 이 출력에 연결해 보겠습니다.

## 0. 출력에 사용한 빌드

Node.js 22.22.3(V8 12.4.254.21-node.56)에서 실행했습니다. `%DebugPrint`를 쓰기 위해 `--allow-natives-syntax` 옵션을 켰습니다. 특정 V8 리비전을 빌드해서 볼 때는 개발용 셸 [`d8`](https://v8.dev/docs/d8)도 사용할 수 있습니다.

~~~sh
nvm install 22.22.3
nvm use 22.22.3
node --version
node -p "process.versions.v8"
node -p "process.config.variables.v8_enable_pointer_compression"
node -p "process.config.variables.v8_enable_sandbox"
~~~

마지막 두 명령은 각각 `0`을 출력했습니다. 이 Node 빌드에서는 Pointer Compression과 V8 Sandbox가 꺼져 있습니다. 출력에서 `0x`로 시작하는 주소는 16진수 표기입니다. 아래의 `S0`, `S1`, `S2` 주소는 **같은 실행**에서 얻은 값이고 실행을 다시 하면 달라집니다. 객체 실험용 JavaScript 블록은 `heap.js`에 순서대로 이어 붙였습니다.

## 1. 객체 생성 직후

먼저 이름과 나이만 넣고 출력했습니다.

~~~js
const o = { name: 'Kim', age: 20 };
console.log('S0: 생성 직후');
%DebugPrint(o);
~~~

~~~sh
node --allow-natives-syntax heap.js
~~~

긴 출력에서 객체의 필드와 속성 위치만 남겼습니다.

~~~text
S0: 생성 직후
DebugPrint: 0x2d2e8b52a3d1: [JS_OBJECT_TYPE]
 - map: 0x1ed7fc5e6471 <Map[40](HOLEY_ELEMENTS)> [FastProperties]
 - elements: 0x384b2c200c31 <FixedArray[0]> [HOLEY_ELEMENTS]
 - properties: 0x384b2c200c31 <FixedArray[0]>
 - All own properties (excluding elements): {
    #name: ... <String[3]: #Kim> (... data field 0), location: in-object
    #age: 20 (... data field 1), location: in-object
 }
0x1ed7fc5e6471: [Map] in OldSpace
 - instance size: 40
 - inobject properties: 2
 - instance descriptors (own) #2: ... <DescriptorArray[2]>
~~~

첫 줄의 `[JS_OBJECT_TYPE]`은 `o`가 V8 힙의 `JSObject`라는 뜻입니다. `map`은 JavaScript의 `new Map()`이 아닙니다. V8이 객체의 형태를 기록하는 내부 Map을 가리킵니다. `name`과 `age`는 각각 `data field 0`과 `data field 1`이며 두 줄 모두 `location: in-object`로 끝납니다. `name` 필드에는 `Kim` 문자열을 가리키는 참조가, `age` 필드에는 정수 20이 들어 있습니다.[^3]

여기서 `properties`와 `elements`는 주소가 같습니다. 둘 다 `0x384b2c200c31`의 빈 `FixedArray[0]`을 가리킵니다. 아직 본체 밖에 저장할 이름 붙은 속성도, 숫자 인덱스도 넣지 않았기 때문입니다. `HOLEY_ELEMENTS`라는 표시는 Map에 기록된 원소 종류입니다. 이 시점의 `elements`는 비어 있으므로 그 글자만 보고 중간에 빈 인덱스가 있다고 읽으면 안 됩니다.

![생성 직후 JSObject의 Map, in-object 필드, 빈 properties와 elements](/images/ko/inside-the-v8-heap/jsobject-fields.svg)

`Map[40]`의 40은 이 빌드에서 이 Map을 쓰는 **JSObject의 크기**입니다. 출력 아래쪽 `instance size: 40`과 같은 40바이트입니다. Map 객체 자체가 40바이트라는 뜻은 아닙니다. `DescriptorArray[2]`에는 `name`과 `age` 같은 속성의 이름과 값이 놓인 위치에 관한 정보가 있습니다. 실제 값 `Kim`과 20의 저장소는 아닙니다.[^3]

Node 22의 `deps/v8/src/objects/js-objects.tq`에서 필드 선언만 추리면 다음과 같습니다.[^4]

~~~cpp
extern class JSReceiver extends HeapObject {
  properties_or_hash: SwissNameDictionary|FixedArrayBase|PropertyArray|Smi;
}
extern class JSObject extends JSReceiver {
  // ...
  elements: FixedArrayBase;
}
~~~

`%DebugPrint`의 `properties` 줄은 소스의 `properties_or_hash` 필드와, `elements` 줄은 `JSObject.elements`와 연결됩니다. `properties_or_hash`는 항상 `PropertyArray`인 게 아닙니다. 방금 출력한 `S0`에서는 빈 `FixedArray[0]`입니다. Map 참조는 기본 힙 객체의 필드로 정의됩니다.[^5]

## 2. city 추가

`heap.js`의 다음 줄에서 `city`를 넣었습니다. `name`과 `age`가 객체 본체의 두 필드를 이미 쓰고 있습니다. `S1` 출력에서 새 값의 위치를 확인했습니다.

~~~js
o.city = 'Seoul';
console.log('S1: city 추가');
%DebugPrint(o);
~~~

~~~text
S1: city 추가
DebugPrint: 0x2d2e8b52a3d1: [JS_OBJECT_TYPE]
 - map: 0x104dfb9dddd1 <Map[40](HOLEY_ELEMENTS)> [FastProperties]
 - elements: 0x384b2c200c31 <FixedArray[0]> [HOLEY_ELEMENTS]
 - properties: 0x178db22a74f1 <PropertyArray[3]>
 - All own properties (excluding elements): {
    #name: ... location: in-object
    #age: 20 ... location: in-object
    #city: ... <String[5]: #Seoul> (... data field 2),
           location: properties[0]
 }
0x104dfb9dddd1: [Map] in OldSpace
 - unused property fields: 2
 - back pointer: 0x1ed7fc5e6471 <Map[40](HOLEY_ELEMENTS)>
 - instance descriptors (own) #3: ... <DescriptorArray[3]>
~~~

`o`의 주소 `0x2d2e8b52a3d1`은 `S0`와 같습니다. 대신 Map 주소는 `0x1ed7fc5e6471`에서 `0x104dfb9dddd1`로 바뀌었습니다. 새 Map의 `back pointer`도 이전 Map을 가리킵니다. `city`가 생기면서 객체의 속성 배치가 달라진 것입니다.[^3]

`properties`도 빈 `FixedArray[0]`에서 `PropertyArray[3]`으로 바뀌었습니다. `city` 줄의 `location: properties[0]`이 실제 값 `Seoul`의 위치입니다. `name`과 `age`는 여전히 `in-object`이고 `elements` 주소도 그대로입니다.

`data field 2`를 `properties[2]`로 착각하기 쉽습니다. `data field 2`는 `name`(0), `age`(1) 다음인 세 번째 데이터 필드라는 뜻입니다. 실제 저장 위치는 객체 본체 밖 `PropertyArray`의 첫 슬롯, 즉 `properties[0]`입니다. `PropertyArray[3]`의 3은 확보한 슬롯 수이며 `unused property fields: 2`가 아직 비어 있는 두 칸을 알려줍니다. `DescriptorArray[3]`의 3은 속성 디스크립터 수입니다. 두 숫자는 같아도 뜻이 다릅니다.

## 3. 숫자 인덱스 추가

같은 객체에 `o[0] = 7`을 넣고 한 번 더 출력했습니다.

~~~js
o[0] = 7;
console.log('S2: 0번 인덱스 추가');
%DebugPrint(o);
~~~

~~~text
S2: 0번 인덱스 추가
DebugPrint: 0x2d2e8b52a3d1: [JS_OBJECT_TYPE]
 - map: 0x104dfb9dddd1 <Map[40](HOLEY_ELEMENTS)> [FastProperties]
 - elements: 0x178db22a77b9 <FixedArray[17]> [HOLEY_ELEMENTS]
 - properties: 0x178db22a74f1 <PropertyArray[3]>
 - All own properties (excluding elements): {
    #name: ... location: in-object
    #age: 20 ... location: in-object
    #city: ... location: properties[0]
 }
 - elements: 0x178db22a77b9 <FixedArray[17]> {
           0: 7
        1-16: <the_hole_value>
 }
~~~

`S1`과 `S2`를 나란히 보면 Map과 `properties` 주소는 그대로입니다. 바뀐 것은 `elements`입니다. 빈 `FixedArray[0]` 대신 `FixedArray[17]`이 생겼고 0번 칸에 7이 들어갔습니다. V8은 이 예제의 정수 인덱스 속성을 이름 붙은 속성의 `PropertyArray`와 따로 저장합니다.[^3] `o[0]`과 `o['0']`은 JavaScript에서 같은 속성을 읽습니다.

`FixedArray[17]`의 17은 V8이 이 실행에서 확보한 원소 저장소의 칸 수입니다. 1번부터 16번까지의 `the_hole_value`는 아직 채워지지 않은 내부 슬롯을 나타냅니다. `o`가 길이 17인 JavaScript 배열로 바뀐 것은 아닙니다. `heap.js` 끝에 다음 코드를 붙여 보면 차이가 드러납니다.

~~~js
console.log(o[0]);              // 7
console.log(o['0']);            // 7
console.log(o[1]);              // undefined
console.log(1 in o);            // false
console.log(o.length);          // undefined
console.log(Array.isArray(o));  // false
~~~

`o[1]`은 읽으면 `undefined`가 나오지만 `1 in o`는 `false`입니다. 값이 `undefined`인 속성이 있는 게 아니라 1번 속성 자체가 없습니다. `FixedArray`의 17칸은 JavaScript의 `length`가 아니라 V8 내부 저장소의 수용량입니다.

![city와 숫자 인덱스 0이 최종 객체의 서로 다른 저장소에 놓인 모습](/images/ko/inside-the-v8-heap/properties-elements.svg)

세 출력을 다시 비교해 보면 `city`를 추가할 때는 Map과 `properties`가, 숫자 인덱스를 추가할 때는 이 실행에서 `elements`가 바뀌었습니다. 다만 숫자 인덱스를 추가해도 Map이 언제나 유지되는 것은 아닙니다. 원소 종류가 전이하는 경우에는 Map도 달라질 수 있습니다. 여기서는 `HOLEY_ELEMENTS`가 계속 유지됐습니다.

아래 그림의 M0는 `S0`의 Map(`0x1ed7fc5e6471`), M1은 `S1`과 `S2`의 Map(`0x104dfb9dddd1`)을 뜻합니다.

![S0, S1, S2에서 Map, properties, elements가 바뀌는 순서](/images/ko/inside-the-v8-heap/state-changes.svg)

### 세 출력을 한 번에 재현

`S0`, `S1`, `S2`의 `%DebugPrint`를 한 번에 재현하는 `heap.js` 코드입니다.

~~~js
const o = { name: 'Kim', age: 20 };
console.log('S0: 생성 직후');
%DebugPrint(o);

o.city = 'Seoul';
console.log('S1: city 추가');
%DebugPrint(o);

o[0] = 7;
console.log('S2: 0번 인덱스 추가');
%DebugPrint(o);
~~~

## 4. 20은 Smi, 1.5는 HeapNumber

`S0`의 `#age: 20`에는 별도 숫자 객체 주소가 보이지 않습니다. 반면 `#name` 옆에는 문자열 객체 주소가 있습니다. 숫자 20과 1.5를 따로 출력해 내부 표현을 확인했습니다.

~~~js
console.log(typeof 20);   // 'number'
console.log(typeof 1.5);  // 'number'
~~~

JavaScript에서는 둘 다 `number`입니다. V8의 `%DebugPrint` 결과는 다릅니다.

~~~sh
node --allow-natives-syntax -e "%DebugPrint(20); %DebugPrint(1.5)"
~~~

~~~text
DebugPrint: Smi: 0x14 (20)

DebugPrint: 0x14aa306a3019: [HeapNumber] in OldSpace
 - value: 1.5
~~~

`20`은 `Smi`라는 작은 정수 표현으로 나옵니다. 별도의 숫자 객체 없이 Tagged 값에 정수를 직접 담을 수 있습니다. `1.5`는 이 출력에서 `HeapNumber` 객체로 나타나고 객체 안의 `value`가 1.5입니다. Tagged 값은 작은 정수인지 힙 객체 참조인지 구별할 수 있게 인코딩됩니다.[^1]

`Smi: 0x14 (20)`의 `0x14`는 20을 16진수로 표시한 숫자입니다. 메모리에 저장된 Tagged 슬롯의 원시 비트열을 출력한 값은 아닙니다. `HeapNumber` 주소도 다시 실행하면 바뀝니다. `1.5`가 언제나 `HeapNumber`에 담기는 것도 아닙니다. 저장 위치에 따라 태그 없는 `Double`로 놓일 수 있습니다.[^2]

![Smi 값과 HeapNumber 객체를 나란히 놓은 DebugPrint 그림](/images/ko/inside-the-v8-heap/tagged-values.svg)

## 5. 주소와 Pointer Compression

이번에는 로그 첫 줄의 주소를 보겠습니다. `S0`에는 `0x2d2e8b52a3d1`이 찍혔습니다. 일반 힙 객체 참조에는 태그 값 1이 붙으므로 이 빌드에서 객체 시작 주소는 `0x2d2e8b52a3d0`입니다. V8의 `HeapObject::address()`도 참조에서 `kHeapObjectTag`를 빼서 시작 주소를 구합니다.[^5] 메모리 덤프와 `%DebugPrint` 출력을 비교할 때 이 한 칸 차이를 확인해야 합니다.

위 주소는 Pointer Compression이 **꺼진** Node 빌드의 출력입니다. 압축이 켜진 구성에서 포인터가 어떻게 저장되는지는 별도 예로 보겠습니다. 힙 객체 참조는 4GB 주소 범위의 기준 주소를 공유합니다. 기준이 1000이고 거리가 35라면 주소는 1035입니다. 각 참조에는 기준 주소 전체 대신 거리와 태그를 담은 32비트 값을 저장할 수 있습니다.[^1]

가상의 기준 주소를 `B = 0x0000_1000_0000_0000`으로 두겠습니다. 객체 시작 주소가 `B + 0x1234`라면 일반 힙 객체의 Tagged 참조는 `B + 0x1235`이고 압축해서 저장하는 값은 `0x0000_1235`입니다. 읽을 때 기준 주소와 합치면 Tagged 참조를 복원할 수 있습니다. 숫자는 위 Node 출력에서 측정한 값이 아닙니다.[^1]

![압축 포인터 활성 구성에서 기준 주소와 32비트 Tagged 값을 합치는 가상 예](/images/ko/inside-the-v8-heap/compressed-reference.svg)

같은 압축 구성의 `Smi` 20은 `0x0000_0028`(20을 한 비트 왼쪽으로 옮긴 값)으로 저장할 수 있습니다. 앞서 본 `DebugPrint: Smi: 0x14 (20)`와 다른 숫자입니다. `DebugPrint`는 정수 20을 16진수로 표시했지 압축된 Tagged 비트를 그대로 보여준 게 아니기 때문입니다.[^1]

`%DebugPrint`에 64비트 주소처럼 보이는 값이 나와도 실제 필드가 4바이트인지 8바이트인지는 그 출력만으로 결정할 수 없습니다. 분석할 때는 대상 빌드의 Pointer Compression 설정과 필드 정의를 함께 봐야 합니다.[^1] [What is V8 Sandbox?](/ko/blog/what-is-v8-sandbox/)에서 다룬 Sandboxed Pointer는 V8 Sandbox 안의 더 넓은 주소 범위를 가리키며 Pointer Compression과 적용 대상이 다릅니다.

## 참고 자료

[^1]: <https://v8.dev/blog/pointer-compression>
[^2]: <https://v8.dev/blog/mutable-heap-number>
[^3]: <https://v8.dev/blog/fast-properties>
[^4]: <https://github.com/nodejs/node/blob/v22.22.3/deps/v8/src/objects/js-objects.tq>
[^5]: <https://github.com/nodejs/node/blob/v22.22.3/deps/v8/src/objects/heap-object.h>
