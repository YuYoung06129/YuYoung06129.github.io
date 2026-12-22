---
title: 'What is V8 Sandbox?'
description: 'V8 Sandbox의 위협 모델과 메모리 경계, 포인터·테이블·Trusted Space가 힙 손상을 어떻게 가두는지 살펴봅니다.'
publishDate: 2026-12-04
readingMinutes: 100
tags: [javascript, v8, security, sandbox]
language: 한국어
draft: false
comment: false
---

앞 글 [What is V8?](/ko/blog/what-is-v8/)에서는 JavaScript가 Bytecode와 기계어로 실행되는 과정, Map과 ElementsKind가 객체의 형태를 설명하는 방식을 다뤘습니다. 그 내부에서 메모리 손상이 일어나면 영향이 프로세스의 다른 영역으로 이어질 수 있습니다. V8 Sandbox는 이 영향을 제한하기 위해 만든 메모리 경계입니다.

Chrome의 Renderer Sandbox도 이름에 `Sandbox`가 들어가지만 보호하는 경계가 다릅니다. 두 경계를 혼동하면 취약점의 영향 범위를 잘못 읽기 쉽습니다.

아래의 구현 설명은 2026년 12월 4일 확인한 V8 소스 커밋 `7d0763b`를 기준으로 합니다. V8은 계속 바뀌므로 구조를 특정 취약점에 적용할 때는 그 취약점이 영향을 준 버전의 코드를 다시 봐야 합니다.

## 1. 두 개의 Sandbox

Chrome에서 웹 페이지의 JavaScript는 주로 Renderer Process 안의 V8에서 실행됩니다. Chrome은 이 프로세스의 파일·네트워크·운영체제 자원 접근을 제한합니다. 이것이 Chrome Renderer Sandbox입니다.

V8 Sandbox는 그보다 안쪽에 있습니다. Renderer Process와 같은 프로세스 안에 큰 가상 주소 영역을 마련해 신뢰할 수 없는 V8 객체를 그 안에 둡니다. 이 영역의 메모리가 손상되어도 프로세스의 다른 영역을 손상시키기 어렵게 하는 것이 목표입니다.[^1]

이 경계는 새 프로세스를 만들지 않습니다. 기본 구성에서는 소프트웨어적으로 포인터와 길이의 표현을 제한하고 바깥쪽 참조를 검증합니다. 주소 예약과 접근 불가 영역도 쓰지만 페이지 권한만으로 Sandbox 전체를 격리하는 구조는 아닙니다. 고정한 커밋에는 기본값이 꺼진 실험적 하드웨어 지원 옵션도 있으므로 특정 빌드에서는 이 설정까지 확인해야 합니다.[^1][^7]

V8 Sandbox의 활성화 여부는 `v8_enable_sandbox` GN 빌드 설정으로 정해집니다. 실행 중 옵션으로 바꿀 수 없습니다. 고정한 README에 따르면 지원되는 64비트 구성에서 기본 활성화됩니다.[^1][^2]

소프트웨어 방식이 격리하는 대상은 V8 힙과 그 안의 데이터입니다. 스택에는 함수의 반환 주소나 운영체제와 주고받는 포인터가 놓일 수 있으므로 이 영역에 넣지 않습니다.

![Renderer Process 안의 V8 Sandbox와 바깥쪽 Chrome Renderer Sandbox](/images/ko/what-is-v8-sandbox/boundaries.svg)

V8 Sandbox를 벗어났다는 말과 Chrome Renderer Sandbox를 벗어났다는 말은 다릅니다. 앞의 것은 프로세스 내부 메모리 경계, 뒤의 것은 제한된 프로세스의 권한 경계를 가리킵니다. Node.js도 V8을 쓰지만 Chrome의 Renderer Process 안에서 실행되는 것은 아닙니다. V8을 넣어 쓰는 프로그램마다 바깥쪽 경계는 달라질 수 있습니다.

이름이 비슷한 V8의 `Isolate`도 별개입니다. Isolate는 상태가 분리된 V8 엔진 인스턴스입니다. V8 Sandbox는 손상된 메모리가 프로세스의 다른 영역에 영향을 주지 못하게 하려는 주소 공간의 경계입니다. Isolate 또는 JavaScript Context의 존재만으로 여기서 설명하는 메모리 방어가 생기는 것은 아닙니다.[^7]

## 2. 위협 모델

V8은 일반적인 엔진 취약점 때문에 공격자가 Sandbox *안의* 메모리를 임의로, 여러 스레드에서 동시에 읽고 쓸 수 있다고 가정합니다.[^2]

그 상태에서도 **Sandbox 밖 메모리를 손상시키지 못하게 하는 것**이 목표입니다. 공식 README는 공격자가 Sandbox 밖 메모리를 읽을 수도 있다고 가정합니다.[^2]

README는 안전한 영역 안에 갇힌 쓰기와 사용 시 다시 검사되는 카운터를 바깥쪽 메모리 손상으로 보지 않습니다. Sandbox 위반은 보호되지 않은 바깥쪽 메모리를 실제로 손상시킨 경우입니다.[^2]

V8의 최적화 컴파일러나 런타임이 객체의 상태를 잘못 판단하면 원래 허용되지 않아야 할 힙 접근이 생길 수 있습니다. Sandbox는 그런 버그가 없다고 전제하지 않습니다. 안쪽 객체의 필드와 데이터가 이미 뒤틀린 상태에서 쓰기가 바깥쪽 메모리까지 닿을 수 있는지를 살핍니다.

![V8 Sandbox의 가정과 보호 목표](/images/ko/what-is-v8-sandbox/threat-model.svg)

| 관찰한 현상 | V8 Sandbox 관점에서의 의미 |
| --- | --- |
| JavaScript 예외 또는 정상적인 Deoptimization | 메모리 손상의 증거가 아님 |
| Sandbox 안 객체가 손상되거나 그 안에서 충돌 | 방어가 가정하는 범위 안의 현상일 수 있음 |
| 신뢰할 수 없는 값 때문에 Sandbox 밖 메모리가 손상됨 | 경계 위반을 의심해야 함 |
| Renderer 안에서 코드 실행이 확인됨 | Chrome Renderer Sandbox도 벗어났다는 뜻은 아님 |

## 3. Sandbox의 가상 주소 공간

V8 Sandbox는 지원되는 64비트 구성에서 프로세스의 가상 주소 공간 일부를 사용합니다. 아래 그림은 기본 데스크톱 설정의 Sandbox 크기인 1TB를 예로 듭니다. V8 소스가 `1TB`라 부르는 크기는 $2^{40}$ 바이트, 즉 1 TiB(1024 GiB)입니다. 고정한 커밋에는 Android와 일부 아키텍처의 128GB, iOS의 16GB 구성도 정의돼 있습니다.[^3]

### 1TB 주소 범위 & 실제 메모리

여기서 1TB는 Sandbox 본체가 다루는 가상 주소 범위의 길이입니다. 완전 예약 구성에서는 V8이 운영체제에서 연속된 1TB 주소 구간을 예약해 다른 할당이 그 주소에 들어오지 못하게 합니다. RAM 1TB를 곧바로 채우는 과정은 아닙니다. 힙 객체나 버퍼가 필요해지면 그 범위 안의 페이지를 실제로 할당해 사용합니다.[^4]

가상 주소 범위는 Sandbox가 차지하도록 정한 주소의 길이이고, 실제로 할당한 페이지는 객체와 버퍼가 생기면서 늘어납니다. 운영체제가 그 페이지를 물리 메모리로 뒷받침하는 양은 또 별개입니다. 작업 관리자에서 보이는 메모리 사용량을 1TB와 바로 비교할 수 없습니다. 연속된 큰 주소 범위를 확보할 수 있는지도 플랫폼의 가상 주소 공간과 예약 API에 달려 있습니다.

완전 예약 구성에서 Sandbox 본체의 시작 주소를 `B`라고 하겠습니다. 본체는 `B`부터 `B + 1TB` 직전까지의 가상 주소를 차지합니다. `B + 1GB`에 객체 하나가 놓였다고 해서 앞의 1GB까지 모두 RAM을 썼다는 뜻은 아닙니다.[^4]

이 1TB의 앞쪽에는 4GB pointer compression 영역이 있습니다. 일반적인 V8 힙 객체는 이 영역에 놓입니다. 4GB 영역은 1TB Sandbox에 포함되며, 이미 사용한 힙 메모리의 양을 뜻하지 않습니다. 그 밖의 Sandbox 내부에는 ArrayBuffer의 데이터 같은 큰 backing store가 놓일 수 있습니다. Bytecode 객체나 JIT 코드 관련 메타데이터처럼 손상되면 위험한 일부 객체는 Sandbox 밖의 Trusted Space에 둡니다.[^5]

![데스크톱 1TB Sandbox 예시: 안쪽 4GB 힙 영역과 바깥쪽 Trusted Space](/images/ko/what-is-v8-sandbox/address-space.svg)

그림은 완전 예약 데스크톱 구성의 포함 관계만 나타냅니다. 영역의 폭은 실제 비율이 아닙니다.

두 범위를 숫자로 비교하면 4GB는 $2^{32}$ 바이트로 1TB의 1/256입니다. 압축 포인터는 4GB 힙 영역의 위치를 32비트 값으로 나타냅니다. Sandboxed Pointer는 1TB Sandbox 안의 위치를 40비트로 표현할 수 있는 오프셋으로 나타냅니다. 둘 다 주소를 표현하는 범위에 관한 숫자입니다.

완전 예약 구성에서는 1TB Sandbox 본체 바깥 양끝에 접근할 수 없는 guard region을 추가합니다. 이 구성의 전체 예약량은 1TB보다 큽니다. 주소가 Sandbox 범위를 벗어났을 때 곧바로 다른 용도의 프로세스 메모리에 닿지 않게 하려는 장치입니다. 이 구성의 Sandbox 주소 공간에는 실행 가능한 페이지를 매핑하지 않도록 최대 페이지 권한도 읽기·쓰기로 제한합니다. 생성된 기계어를 두는 Code Space가 별도로 필요한 이유 중 하나입니다.[^4]

반면 부분 예약 fallback에서는 Sandbox가 다루는 논리적 `size`는 그대로여도 실제로 확보한 `reservation_size`가 더 작습니다. 본체를 둘러싼 큰 guard region도 없습니다. 예약하지 않은 논리적 Sandbox 범위에는 **다른 용도의 메모리가 들어올 수 있습니다.** V8 소스도 이 구성이 완전 예약에서 기대하는 보안 성질을 갖지 못한다고 명시합니다. 어느 구성에서든 guard region이 Sandbox 안에서의 잘못된 접근까지 막는 것은 아닙니다.[^4]

### Pointer Compression의 한계

Pointer Compression은 원래 메모리를 아끼기 위해 만든 기술입니다. 일반적인 힙 객체는 4GB 안의 오프셋으로 표현할 수 있습니다. 그러나 V8에는 4GB 밖의 backing store와 호스트가 소유한 외부 객체도 있습니다. 그 주소를 안쪽 객체에 원시 64비트 포인터로 저장해 그대로 신뢰하면, 안쪽 메모리가 손상됐을 때 포인터가 바깥쪽을 가리킬 수 있습니다. Sandbox는 안쪽의 큰 데이터에 더 넓은 오프셋을 쓰고 바깥쪽 객체에는 테이블 핸들을 씁니다.[^1]

## 4. 포인터의 주소 표현

참조 대상이 Sandbox 안쪽인지 바깥쪽인지에 따라 포인터 표현이 달라집니다.[^5]

| 표현 | 저장하는 값 | 가리키는 대상 |
| --- | --- | --- |
| Compressed Pointer | 4GB 힙 영역의 기준 주소에서 떨어진 거리 | Sandbox 안의 V8 힙 객체 |
| Sandboxed Pointer | Sandbox 기준 주소에서 떨어진 거리 | Sandbox 안의 backing store 등 |
| External Pointer | 바깥쪽 포인터 테이블을 조회하는 핸들 | Sandbox 밖의 C++ 객체 (`ArrayBufferExtension` 등) |
| Trusted Pointer | Trusted Pointer Table을 조회하는 핸들 | Sandbox 밖의 신뢰된 V8 객체 |
| Protected Pointer | Trusted Space 기준의 참조 | 신뢰된 객체에서 다른 신뢰된 객체 |

여기서 오프셋은 기준 주소에서 떨어진 거리, 핸들은 바깥쪽 테이블의 항목을 찾는 번호입니다. 둘 다 Sandbox 안의 객체가 임의의 프로세스 주소를 직접 담고 사용하는 것과는 다릅니다.

![4GB 힙과 1TB Sandbox에서 각각 표현할 수 있는 주소 범위를 비교한 그림](/images/ko/what-is-v8-sandbox/pointer-offsets.svg)

같은 `B`를 기준으로 힙 객체가 `B + 1GB`에 있으면 오프셋은 `1GB`입니다. 4GB 힙 영역에 들어가므로 Compressed Pointer로 표현할 수 있습니다. 별도 backing store가 `B + 5GB`에 있다고 가정하면 오프셋은 `5GB`입니다. 이 값은 32비트 범위를 넘지만 1TB Sandbox 안이므로 40비트 Sandboxed Pointer로 나타낼 수 있습니다. `1GB`와 `5GB`는 객체나 버퍼의 크기가 아니라 시작 주소에서 떨어진 거리입니다.[^3][^5]

~~~js
const bytes = new Uint8Array(4);
bytes[0] = 7;
~~~

JavaScript에서는 `bytes[0]`에 값을 쓰는 일만 보입니다. 엔진이 원소 데이터를 찾으려면 어디에 놓였는지 알아야 하지만, 이 코드만으로는 실제 배치를 단정할 수 없습니다. 작은 TypedArray의 데이터는 힙 객체 안에 함께 놓일 수도 있습니다. 별도의 ArrayBuffer backing store를 쓰는 경우, 고정한 버전의 `JSArrayBuffer`는 Sandboxed Pointer로 Sandbox 안의 데이터를 가리킵니다. `ArrayBufferExtension`처럼 EPT를 쓰는 별도 필드와 backing store 포인터는 구분해야 합니다.[^6][^7]

![별도 backing store를 쓰는 JSArrayBuffer의 backing_store 필드와 extension 필드가 향하는 서로 다른 경로](/images/ko/what-is-v8-sandbox/arraybuffer-fields.svg)

| 코드에서 보는 것 | V8에서 확인할 것 | 이 예시에서 주의할 점 |
| --- | --- | --- |
| `bytes` | `JSTypedArray`를 가리키는 값 | JavaScript 변수 자체가 원소 데이터의 주소는 아님 |
| `bytes[0]`의 저장 위치 | 힙 안의 작은 데이터 또는 별도 backing store | 배치는 버퍼의 형태와 크기 등에 따라 달라짐 |
| 별도 `JSArrayBuffer` backing store | Sandbox 안의 데이터 주소를 나타내는 필드 | 고정한 커밋에서는 Sandboxed Pointer로 읽음 |
| `ArrayBufferExtension` | backing store 포인터와 다른 관리용 필드 | 이 필드가 EPT를 사용함 |

포인터 종류를 확인하려면 JavaScript 값에서 V8 객체, 원소 데이터, 그 주소를 담은 필드까지 내려가야 합니다.

### Compressed Pointer

앞 글에서 본 JSObject와 Map이 일반적인 힙 객체의 예입니다. V8의 Pointer Compression은 원래 메모리 사용량을 줄이기 위해 도입됐습니다. 64비트 주소를 매번 통째로 저장하는 대신 4GB 영역 안의 위치를 32비트 값으로 저장할 수 있습니다.[^5]

개념적으로는 `힙 기준 주소 + 32비트 오프셋 = 객체 주소`입니다. 오프셋으로 표현할 수 있는 범위가 정해져 있으니, 이 표현을 바꿔도 임의의 프로세스 주소가 되지는 않습니다. 단, 가리키는 대상이 여전히 Sandbox 안에 있다는 것과 그 대상의 내용이 올바르다는 것은 다른 문제입니다. 위협 모델상 안쪽의 객체 내용은 손상됐을 수 있습니다.

압축 포인터를 쓴다고 프로세스에서 64비트 주소가 사라지는 것은 아닙니다. V8이 압축된 값을 읽어 실제 객체에 접근할 때는 주소를 다시 만들고, 스택이나 레지스터에는 풀린 주소가 놓일 수 있습니다. 제한하려는 경로는 Sandbox 안의 손상 가능한 필드를 바꿨을 때 임의의 원시 프로세스 주소가 그대로 사용되는 경우입니다.[^5]

### Sandboxed Pointer

일부 데이터는 4GB 힙 영역 밖에도 놓입니다. 예를 들어 큰 버퍼의 backing store는 더 넓은 Sandbox 주소 영역에 놓일 수 있습니다. 이런 안쪽 메모리를 가리킬 때는 Sandbox 기준 주소로부터의 오프셋을 사용합니다. 1TB 영역에서는 주소를 표현하는 데 40비트 오프셋이면 충분합니다.[^5]

`Compressed Pointer`와 `Sandboxed Pointer`는 둘 다 안쪽을 가리키지만 기준 영역의 크기와 용도가 다릅니다.

`object + offset` 같은 표현이 나와도 객체 내부 필드의 오프셋과 Sandbox 기준 주소에서의 오프셋은 구분해야 합니다. 전자는 객체 안에서 필드가 놓인 자리이고 후자는 포인터 자체를 안전한 주소 범위 안에 표현하는 방법입니다.

## 5. 버퍼 길이 제한 & Guard Region

버퍼 접근에는 시작 주소와 길이가 함께 쓰입니다. 시작 주소가 Sandbox 안에 있어도 길이를 마음대로 크게 읽을 수 있다면 접근 끝점은 경계 밖에 닿을 수 있습니다.

`Sandboxed Pointer`는 시작 주소를 Sandbox 기준 오프셋으로 표현하고, `BoundedSize`는 버퍼 길이를 제한된 범위로 읽습니다. 완전 예약 구성의 외곽 guard region은 제한된 오프셋을 더한 접근이 경계 너머의 정상 메모리에 닿는 대신 충돌하도록 돕습니다.

기본 데스크톱의 1TB 구성에서 `Sandboxed Pointer`는 40비트로 표현할 수 있는 오프셋으로 시작 지점을 제한하고 `BoundedSize`는 버퍼 길이를 32GB 미만으로 제한합니다. 고정한 V8 커밋의 완전 예약 구성에서는 앞쪽 guard region이 64GB, 뒤쪽은 추가 예약을 포함해 288GB입니다. 뒤쪽이 더 넓은 까닭은 TypedArray의 접근 주소에 인덱스와 원소 크기로 계산한 이동량이 더해질 수 있기 때문입니다. 플랫폼과 예약 방식에 따라 달라지므로 이 숫자를 모든 V8에 적용해서는 안 됩니다.[^3]

![완전 예약 데스크톱의 앞 64GB·뒤 288GB guard region과 큰 외곽 guard가 없는 부분 예약 구성 비교](/images/ko/what-is-v8-sandbox/guard-regions.svg)

포인터와 길이를 제한해도 모든 배열 접근의 논리적 경계 검사까지 해결되지는 않습니다. 배열 내부에서 잘못된 위치를 읽거나 안쪽의 다른 객체를 망가뜨리는 문제는 여전히 생길 수 있습니다.

## 6. 바깥쪽 객체 & 포인터 테이블

V8은 모든 데이터를 Sandbox 안에 둘 수 없습니다. 브라우저나 Node.js 같은 호스트가 소유한 C++ 객체도 있고 V8이 특별히 보호해야 하는 객체도 있습니다. 안쪽 객체에서 이런 바깥쪽 대상을 참조해야 할 때는 테이블을 한 번 거칩니다.[^5]

![Sandbox 안의 핸들이 밖의 포인터 테이블을 거쳐 대상에 도달하는 과정](/images/ko/what-is-v8-sandbox/pointer-tables.svg)

그림의 `handle`은 대상의 실제 주소가 아니라 Sandbox 밖 테이블의 항목을 찾는 값입니다. 그 항목에는 실제 포인터와 대상의 종류를 구분하는 타입 태그가 있습니다. 조회할 때 예상한 타입과 맞는지 확인하는 대상은 안쪽 객체의 필드가 아니라 바깥쪽 테이블 항목입니다. 안쪽 필드를 신뢰할 수 없어도 테이블 항목 자체는 안쪽에서 직접 수정할 수 없도록 둡니다.[^5]

### External Pointer Table

`ExternalPointerTable`(EPT)은 Sandbox 밖의 C++ 대상 주소를 안쪽 객체에서 참조할 때 사용합니다. 호스트가 소유한 객체뿐 아니라 앞에서 본 `ArrayBufferExtension`도 EPT를 사용합니다. 안쪽 객체에는 테이블 핸들을 저장하고 실제 주소는 바깥쪽 테이블에 둡니다.[^5][^6]

안쪽 필드 하나를 임의의 64비트 주소로 바꿔 그 주소를 곧바로 역참조하는 상황을 막으려는 구조입니다. 다만 타입 검사가 곧 객체의 동일성을 보장하지는 않습니다. V8 용어집도 같은 타입의 다른 유효한 핸들로 바꿔치기할 가능성을 명시합니다.[^5]

호스트의 C++ 자원과 V8이 별도 sweeper로 추적하는 `ArrayBufferExtension`은 관리 경로가 다릅니다. EPT 항목과 대상의 유효성을 함께 관리하려면 테이블 항목을 GC와 연계해 추적하거나 자원이 사라졌을 때 무효화해야 합니다.[^7]

Chrome에서는 V8 바깥에 Blink가 관리하는 C++ 힙도 있습니다. 현재 V8 소스에는 이런 `CppHeap` 객체를 위한 별도의 `CppHeapPointerTable`도 있습니다.[^7]

### Trusted Pointer Table & Trusted Space

V8 내부에는 변조되면 위험한 객체가 있습니다. Bytecode와 실행 코드 관련 메타데이터가 그 예입니다. `BytecodeArray`처럼 Sandbox 밖의 `Trusted Space`에 놓인 객체를 안쪽에서 참조할 때는 포인터 테이블 핸들을 사용합니다. `TrustedPointerTable`(TPT)은 그중 하나입니다.[^5]

신뢰된 객체끼리의 참조에는 `Protected Pointer`를 쓸 수 있습니다. 이 참조와 가리키는 객체가 모두 Trusted Space에 있다면 Sandbox 안의 메모리를 바꾸는 능력만으로는 직접 고칠 수 없습니다. 반면 안쪽에서 신뢰된 객체를 가리키는 핸들은 손상 가능성을 고려해야 합니다. 타입 검사는 유효한 종류의 객체인지 확인하지만 그것이 원래 의도한 *바로 그 객체*인지까지 보장하는 것은 아닙니다.

용어집은 `TrustedObject`와 `ExposedTrustedObject`도 구분합니다. 둘 다 신뢰된 영역의 객체지만 뒤의 것은 안쪽 객체에서 접근해야 하므로 테이블의 항목을 가집니다. 안쪽에서 참조할 필요가 없는 신뢰된 객체를 굳이 테이블에 노출할 이유는 없습니다.[^5]

Bytecode를 보면 이 구분이 드러납니다. Ignition이 실행할 명령을 담은 `BytecodeArray`를 공격자가 마음대로 바꿀 수 있는 안쪽 메모리에 두고 신뢰할 수는 없습니다. V8은 이런 실행 관련 객체를 바깥쪽에 두고, 안쪽에서 접근해야 하는 경우에는 테이블 핸들을 통해 참조합니다.

고정한 소스에서 `BytecodeArray`는 Trusted Space에 있습니다. `Code`도 신뢰된 객체지만 내장 함수용 일부 `Code`는 read-only space에 놓일 수 있습니다. 생성된 기계어 바이트를 담는 `InstructionStream`은 Sandbox 밖의 별도 Code Space에 있습니다.[^7]

`BytecodeArray`에는 공개 단계도 있습니다. 고정한 커밋의 `BytecodeVerifier::Verify`는 설정에 따라 전체 검증이나 경량 검증을 실행한 다음 `MarkVerified`로 객체를 Sandbox 안에서 접근 가능한 상태로 표시합니다. 하지만 경량 검증은 기본적으로 꺼져 있고 전체 검증도 릴리스 빌드에서는 기본적으로 꺼져 있습니다. 두 설정이 모두 꺼져 있으면 내용 검사 없이 공개 단계만 거칩니다. 따라서 `MarkVerified`가 호출됐다는 사실만으로 Bytecode의 내용이 검증됐다고 판단하면 안 됩니다.[^7]

코드 포인터와 함수 호출에 쓰이는 테이블의 정확한 이름과 경로는 V8 버전에 따라 달라질 수 있습니다. 용어집은 `CodePointerTable`을 설명합니다. 이 글에서 고정한 커밋의 `JSDispatchTable`은 JavaScript 함수의 진입점과 매개변수 수를 한 항목에 보관합니다.[^5][^7]

바깥쪽 포인터를 테이블로 관리해도, Sandbox 안 객체에서 읽은 숫자를 그대로 믿고 밖의 메모리에 쓰면 경계를 넘을 수 있습니다. V8 공식 글의 설명용 코드에서는 `TotalNumberOfProperties()`로 Sandbox 밖의 `std::vector` 크기를 정합니다. 반복문은 `NumberOfInObjectProperties()`를 상한으로 씁니다. 정상적인 객체에서는 뒤의 수가 앞의 수를 넘지 않아야 합니다. 안쪽 필드가 손상돼 이 관계가 깨지면 벡터 끝을 넘어 쓰게 됩니다.[^1]

벡터에 쓸 때 인덱스가 범위 안인지 확인해야 합니다. 공식 글은 `SBXCHECK` 같은 명시적 범위 검사를 해법으로 제시합니다.[^1]

## 참고 자료

[^1]: <https://v8.dev/blog/sandbox>
[^2]: <https://chromium.googlesource.com/v8/v8/+/7d0763bbd342a1905f2963a15d805f448b7e94ec/src/sandbox/README.md>
[^3]: <https://chromium.googlesource.com/v8/v8/+/7d0763bbd342a1905f2963a15d805f448b7e94ec/include/v8-internal.h>
[^4]: <https://chromium.googlesource.com/v8/v8/+/7d0763bbd342a1905f2963a15d805f448b7e94ec/src/sandbox/sandbox.cc>
[^5]: <https://chromium.googlesource.com/v8/v8/+/7d0763bbd342a1905f2963a15d805f448b7e94ec/src/sandbox/GLOSSARY.md>
[^6]: <https://chromium.googlesource.com/v8/v8/+/7d0763bbd342a1905f2963a15d805f448b7e94ec/src/objects/js-array-buffer-inl.h>
[^7]: <https://chromium.googlesource.com/v8/v8/+/7d0763bbd342a1905f2963a15d805f448b7e94ec/>
