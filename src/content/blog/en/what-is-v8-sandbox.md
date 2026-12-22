---
title: 'What is V8 Sandbox?'
description: 'How the V8 Sandbox confines heap corruption with an address-space boundary, bounded pointers, pointer tables, and Trusted Space.'
publishDate: 2026-12-04
readingMinutes: 100
tags: [javascript, v8, security, sandbox]
language: English
draft: false
comment: false
---

In [What is V8?](/blog/what-is-v8/), we followed JavaScript through Bytecode and machine code, then looked at how Map and ElementsKind describe objects. A memory corruption bug in the engine can affect other parts of its process. The V8 Sandbox is a memory boundary meant to contain that damage.

Chrome also has a Renderer Sandbox. The two protect different boundaries, and confusing them can lead to the wrong conclusion about a vulnerability's impact.

The implementation details below refer to V8 commit `7d0763b`, checked on December 4, 2026. V8 changes over time. When applying these details to a particular vulnerability, check the version it affected.

## 1. Two Sandboxes

In Chrome, a web page's JavaScript usually runs in V8 inside a Renderer Process. Chrome restricts that process's access to files, the network, and operating-system resources. This is the Chrome Renderer Sandbox.

The V8 Sandbox sits inside that process. It reserves a large virtual-address region for untrusted V8 objects and aims to keep corruption in that region from reaching other process memory.[^1]

It does not create another process. In its usual configuration, it uses software to constrain the representations of pointers and sizes and to validate references outside the region. Address-space reservations and inaccessible guard regions help, but page permissions alone do not isolate the entire sandbox. The pinned commit also has an experimental hardware-support option that is disabled by default; a particular build may warrant checking that setting.[^1][^7]

The `v8_enable_sandbox` GN build setting determines whether the V8 Sandbox is enabled. It cannot be switched on or off at runtime. According to the pinned README, it is enabled by default in supported 64-bit configurations.[^1][^2]

The software approach confines the V8 heap and its data. The stack stays outside: it may hold return addresses and pointers used to interact with the operating system.

![The V8 Sandbox inside a Renderer Process and the outer Chrome Renderer Sandbox](/images/en/what-is-v8-sandbox/boundaries.svg)

Escaping the V8 Sandbox and escaping the Chrome Renderer Sandbox are different claims. The former crosses a memory boundary within a process; the latter crosses a process privilege boundary. Node.js also embeds V8, but it does not run in a Chrome Renderer Process. The outer boundary depends on the program that embeds V8.

V8's `Isolate` is another distinct concept. An Isolate is an instance of the V8 engine with separate state. The V8 Sandbox is an address-space boundary intended to keep corrupted memory from affecting other process memory. Having an Isolate or a JavaScript Context does not itself provide this memory protection.[^7]

## 2. Threat Model

V8 assumes that an attacker exploiting a typical engine bug can read and write memory *inside* the sandbox arbitrarily, including concurrently across threads.[^2]

The goal is to prevent that attacker from **corrupting memory outside the sandbox**. The official README also assumes that the attacker may be able to read out-of-sandbox memory.[^2]

The README gives examples of writes that do not count as out-of-sandbox memory corruption: writes that always trap in safe regions and updates to counters that are revalidated when actually used. A sandbox violation requires actual corruption of out-of-sandbox memory that is not otherwise safeguarded.[^2]

If V8's optimizing compiler or runtime gets an object's state wrong, it may allow a heap access that should not occur. The sandbox does not assume such bugs are absent. Its boundary must hold even after fields and data inside it have been corrupted.

![The V8 Sandbox attacker assumption and protection goal](/images/en/what-is-v8-sandbox/threat-model.svg)

| Observed behavior | What it means for the V8 Sandbox |
| --- | --- |
| A JavaScript exception or ordinary deoptimization | Not evidence of memory corruption |
| A corrupted object or crash inside the sandbox | May fall within the damage the defense assumes |
| An untrusted value corrupts memory outside the sandbox | A possible sandbox violation |
| Code execution is confirmed inside the Renderer | Does not imply an escape from the Chrome Renderer Sandbox |

## 3. The Sandbox Address Space

On supported 64-bit configurations, the V8 Sandbox occupies part of the process's virtual address space. The diagram below uses the default desktop sandbox size of 1TB. V8 calls this `1TB`, meaning $2^{40}$ bytes, or 1 TiB (1024 GiB). The pinned commit also defines 128GB configurations for Android and some architectures, and a 16GB configuration for iOS.[^3]

### 1TB of Address Space & Actual Memory Use

The 1TB figure is the length of the virtual-address range covered by the sandbox itself. In a fully reserved configuration, V8 reserves a contiguous 1TB range so other allocations cannot occupy those addresses. That does not immediately fill 1TB of RAM. Pages are allocated within the range as heap objects and buffers are needed.[^4]

The reserved address range, the pages allocated within it, and the physical memory backing those pages are different quantities. The number of allocated pages grows with objects and buffers. An operating system's reported memory use therefore cannot be compared directly with 1TB. Whether V8 can reserve a contiguous range that large also depends on the platform's virtual-address space and reservation API.

In a fully reserved configuration, call the start of the sandbox body `B`. Its virtual addresses run from `B` up to, but not including, `B + 1TB`. Suppose one object sits at `B + 1GB`: the preceding 1GB of addresses does not have to occupy RAM.[^4]

The first 4GB of the 1TB range form the pointer-compression area, where ordinary V8 heap objects live. Those 4GB are included in the sandbox; they are neither an additional reservation nor the amount of heap memory already in use. Larger backing stores, such as ArrayBuffer data, can occupy the rest of the sandbox. Some objects whose corruption would be especially dangerous, including Bytecode containers and JIT-code metadata, live outside it in Trusted Space.[^5]

![A desktop 1TB sandbox containing the 4GB heap area, with Trusted Space outside](/images/en/what-is-v8-sandbox/address-space.svg)

The diagram shows containment in a fully reserved desktop configuration. Its widths are not to scale.

Numerically, 4GB is $2^{32}$ bytes, or 1/256 of 1TB. A compressed pointer represents a location in that 4GB heap area with a 32-bit value. A Sandboxed Pointer represents a location in the 1TB sandbox as an offset that fits in 40 bits. These numbers describe addressable ranges.

In a fully reserved configuration, V8 adds inaccessible guard regions at both ends of the sandbox. The total reservation is therefore larger than 1TB. A bad address that runs past the sandbox should land in a guard region instead of other process memory. V8 also caps the maximum page permission within this address space at read/write, so executable pages cannot be mapped there. This is one reason generated machine code needs a separate Code Space.[^4]

With the partial-reservation fallback, the logical sandbox `size` stays the same but the actual `reservation_size` is smaller. The large surrounding guard regions are absent. **Other allocations may occupy the unreserved part of the logical sandbox range.** V8's source explicitly says this setup lacks the security properties expected of a full reservation. Even where present, guard regions do not prevent invalid accesses that stay inside the sandbox.[^4]

### Where Pointer Compression Stops

Pointer Compression was originally designed to save memory. Ordinary heap objects can be represented by offsets within 4GB. V8 also has backing stores beyond that 4GB area and external objects owned by its host. If V8 used a raw 64-bit pointer stored in an in-sandbox object without validating it, corrupting that object could make the pointer target an arbitrary process address. V8 uses wider offsets for data elsewhere inside the sandbox and table handles for objects outside it.[^1]

## 4. Pointer Representations

The representation depends on whether the target lies inside or outside the sandbox.[^5]

| Representation | Value stored | Target |
| --- | --- | --- |
| Compressed Pointer | Offset from the base of the 4GB heap area | V8 heap object inside the sandbox |
| Sandboxed Pointer | Offset from the sandbox base | Backing store or other data inside the sandbox |
| External Pointer | Handle used to look up an out-of-sandbox pointer table | C++ object outside the sandbox, such as `ArrayBufferExtension` |
| Trusted Pointer | Handle used to look up the Trusted Pointer Table | Trusted V8 object outside the sandbox |
| Protected Pointer | Reference relative to the Trusted Space base | One trusted object from another trusted object |

An offset measures distance from a base address. A handle identifies an entry in a table outside the sandbox. Neither gives a corrupted object inside the sandbox a raw process address to use directly.

![Address ranges represented by a pointer into the 4GB heap and one into the 1TB sandbox](/images/en/what-is-v8-sandbox/pointer-offsets.svg)

Using the same `B`, a heap object at `B + 1GB` has an offset of `1GB`. That fits in the 4GB heap area and can be represented by a Compressed Pointer. If a separate backing store sits at `B + 5GB`, its offset is `5GB`. That exceeds the 32-bit range but still fits in the 1TB sandbox's 40-bit Sandboxed Pointer range. The `1GB` and `5GB` values are distances from the base, not the sizes of the object or buffer.[^3][^5]

~~~js
const bytes = new Uint8Array(4);
bytes[0] = 7;
~~~

In JavaScript, we only see the write to `bytes[0]`. The engine must find the element data, but this snippet alone does not tell us where it is stored. A small TypedArray may keep its data within a heap object. When it uses a separate ArrayBuffer backing store, `JSArrayBuffer` in the pinned version points to that in-sandbox data through a Sandboxed Pointer. Its `ArrayBufferExtension` field is separate and uses the EPT; the backing-store pointer does not take that route.[^6][^7]

![The separate backing_store and extension fields of JSArrayBuffer and their pointer paths](/images/en/what-is-v8-sandbox/arraybuffer-fields.svg)

| What the code shows | What to inspect in V8 | Detail in this example |
| --- | --- | --- |
| `bytes` | A value referring to a `JSTypedArray` | The JavaScript variable is not the element-data address |
| Where `bytes[0]` is stored | Small data in the heap or a separate backing store | Placement depends on the buffer's form and size, among other details |
| Separate `JSArrayBuffer` backing store | Field representing an in-sandbox data address | Read as a Sandboxed Pointer in the pinned commit |
| `ArrayBufferExtension` | Management field separate from the backing-store pointer | This field uses the EPT |

To identify a pointer type, follow the JavaScript value to the V8 object, the element data, and finally the field that stores its address.

### Compressed Pointer

JSObject and Map from the previous post are examples of ordinary heap objects. V8 originally introduced Pointer Compression to reduce memory use. Instead of storing a full 64-bit address for each reference, it can store a 32-bit location within a 4GB area.[^5]

Conceptually, `heap base + 32-bit offset = object address`. Changing the offset cannot produce an arbitrary process address because its range is fixed. That guarantee says nothing about the correctness of the object at the resulting address: the threat model allows its contents to be corrupted.

Compressed pointers do not make 64-bit addresses disappear from the process. V8 reconstructs an address when it accesses an object, and the full address may appear on the stack or in a register. The protected path is the one where changing a corruptible field inside the sandbox would otherwise cause an arbitrary raw process address to be used.[^5]

### Sandboxed Pointer

Some data lies outside the 4GB heap area. A large buffer's backing store, for example, may occupy a wider part of the sandbox. A pointer to such in-sandbox memory uses an offset from the sandbox base. With a 1TB sandbox, 40 bits are enough to represent that offset.[^5]

Both `Compressed Pointer` and `Sandboxed Pointer` refer to memory inside the sandbox, but their base regions and uses differ.

An expression such as `object + offset` can mean an offset to a field within an object; that is different from an offset from the sandbox base. The former locates a field. The latter constrains the address represented by a pointer.

## 5. Buffer Sizes & Guard Regions

A buffer access uses both a starting address and a length. Even if the start is inside the sandbox, an unchecked length could put the end of the access beyond the boundary.

A `Sandboxed Pointer` represents the start as an offset from the sandbox base. `BoundedSize` reads the buffer length within a limited range. In a fully reserved configuration, the outer guard regions help make an access past the sandbox fault instead of touching ordinary process memory.

For the default desktop 1TB configuration, the Sandboxed Pointer constrains the start with an offset representable in 40 bits, while `BoundedSize` limits the buffer length to less than 32GB. In the pinned commit's fully reserved configuration, the leading guard region is 64GB; the trailing one, including its additional reservation, totals 288GB. The trailing region is larger because a TypedArray access can add an index scaled by element size to its address. These figures vary by platform and reservation mode, so they do not apply to every V8 build.[^3]

![The leading 64GB and trailing 288GB guard regions of a fully reserved desktop sandbox, compared with partial reservation](/images/en/what-is-v8-sandbox/guard-regions.svg)

Constraining pointers and sizes does not solve every logical bounds-check problem. An invalid access may still read the wrong position in an array or corrupt another object within the sandbox.

## 6. Out-of-Sandbox Objects & Pointer Tables

V8 cannot put all data inside the sandbox. A browser or Node.js may own C++ objects, and V8 has some objects that need special protection. An object inside the sandbox reaches such external targets through a pointer table.[^5]

![An in-sandbox handle reaching a target through a pointer table outside the sandbox](/images/en/what-is-v8-sandbox/pointer-tables.svg)

The `handle` in the diagram is not the target's address; it selects an entry in an out-of-sandbox table. That entry holds the actual pointer and a type tag. On lookup, V8 checks the entry against the expected type. The check is on the table entry, not on a field inside the untrusted object, and that object cannot directly edit the out-of-sandbox entry.[^5]

### External Pointer Table

The `ExternalPointerTable` (EPT) lets an in-sandbox object refer to a C++ target outside the sandbox. It is used for host-owned objects and for `ArrayBufferExtension`, which we saw earlier. The in-sandbox object stores a table handle; the actual address stays in the table outside.[^5][^6]

This prevents a corrupted field from being treated directly as an arbitrary 64-bit address. Type checks do not, however, establish object identity. The V8 glossary notes that an attacker may swap in another valid handle of the same type.[^5]

Host-owned C++ resources and the `ArrayBufferExtension` tracked by V8's separate sweeper are managed through different paths. Keeping EPT entries valid alongside their targets requires tracking entries with GC or invalidating them when a resource goes away.[^7]

Chrome also has a C++ heap managed by Blink outside V8. The pinned V8 source contains a separate `CppHeapPointerTable` for these `CppHeap` objects.[^7]

### Trusted Pointer Table & Trusted Space

Some V8 objects contain data that must not be corrupted, including Bytecode containers and metadata related to executable code. V8 places `BytecodeArray`, for example, in `Trusted Space` outside the sandbox. An in-sandbox reference to such an object uses a handle through the appropriate pointer table. The `TrustedPointerTable` (TPT) is one such table.[^5]

Trusted objects can refer to one another with a `Protected Pointer`. When both the pointer and its target reside in Trusted Space, an attacker who can only modify sandbox memory cannot edit either directly. A handle stored inside the sandbox, however, is still corruptible. A type check establishes that it resolves to an object of the expected kind, not necessarily the *original* object.

The glossary distinguishes `TrustedObject` from `ExposedTrustedObject`. Both live in trusted memory, but the latter needs to be accessible from within the sandbox and therefore owns a pointer-table entry. A trusted object that never needs an in-sandbox reference has no reason to be exposed through a table.[^5]

Bytecode shows why this matters. `BytecodeArray` contains instructions executed by Ignition; V8 cannot trust those instructions if the object sits in memory the attacker can modify. It places such execution-related objects outside the sandbox and uses table handles when they must be reached from inside.

In the pinned source, `BytecodeArray` lives in Trusted Space. `Code` is also a trusted object, though some `Code` objects for builtins can live in read-only space. `InstructionStream` objects containing generated machine code live in a separate Code Space outside the sandbox.[^7]

There is also a step before a `BytecodeArray` is exposed. In the pinned commit, `BytecodeVerifier::Verify` performs full or light verification according to its flags, then calls `MarkVerified` to make the object accessible from within the sandbox. Light verification is off by default, as is full verification in release builds. When both are off, this exposure step occurs without checking the Bytecode contents. A call to `MarkVerified` alone therefore does not prove that the contents were verified.[^7]

The names and lookup paths for code pointers and call tables can change between V8 versions. The glossary describes a `CodePointerTable`. In the pinned commit, a `JSDispatchTable` entry holds a JavaScript function's entrypoint and parameter count together.[^5][^7]

Pointer tables alone do not prevent every write outside the sandbox. The V8 Sandbox post gives an example in which `TotalNumberOfProperties()` sets the size of an out-of-sandbox `std::vector`, while `NumberOfInObjectProperties()` bounds a loop writing to that vector. Normally the latter cannot exceed the former. Corrupting an in-sandbox field can break that relationship and cause a write past the vector's end.[^1]

The write needs an explicit bounds check on its index. The official post uses `SBXCHECK` as an example of such a check.[^1]

## References

[^1]: <https://v8.dev/blog/sandbox>
[^2]: <https://chromium.googlesource.com/v8/v8/+/7d0763bbd342a1905f2963a15d805f448b7e94ec/src/sandbox/README.md>
[^3]: <https://chromium.googlesource.com/v8/v8/+/7d0763bbd342a1905f2963a15d805f448b7e94ec/include/v8-internal.h>
[^4]: <https://chromium.googlesource.com/v8/v8/+/7d0763bbd342a1905f2963a15d805f448b7e94ec/src/sandbox/sandbox.cc>
[^5]: <https://chromium.googlesource.com/v8/v8/+/7d0763bbd342a1905f2963a15d805f448b7e94ec/src/sandbox/GLOSSARY.md>
[^6]: <https://chromium.googlesource.com/v8/v8/+/7d0763bbd342a1905f2963a15d805f448b7e94ec/src/objects/js-array-buffer-inl.h>
[^7]: <https://chromium.googlesource.com/v8/v8/+/7d0763bbd342a1905f2963a15d805f448b7e94ec/>
