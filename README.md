<p align="center">
  <img
    src="assets/OpenTron_Horizontal_Logo.png"
    alt="Open Tron - Stateful Multi-Agent AI Orchestrator for Java"
    width="450">
</p>

<h1 align="center">Open Tron</h1>
<p align="center">
  <strong>Personal AI on Personal Devices | High-Density Java AI Agent Engine</strong>
</p>

<h3 align="center">
  How We Built a High-Density AI Agent Engine on a $1,000 Budget While Silicon Valley Burns Millions
</h3>

<p align="center">
  <a href="https://opentron.it.com">Website</a> •
  <a href="https://github.com/opentron-it-com/OpenTron/blob/main/benchmarks/OpenTron_Benchmark_Executive_Summary.pdf">Benchmarks (PDF)</a> •
  <a href="https://www.producthunt.com/products/opentron">Product Hunt</a>
</p>

---

## What is Open Tron?

**Open Tron** is a high-density, stateful multi-agent AI orchestrator built natively on **Java 21**, **Spring Boot**, and **PostgreSQL**. 

While mainstream AI frameworks rely on heavy Python runtimes (LangChain, CrewAI, AutoGen) that quickly encounter high RAM usage and operational complexity, Open Tron delivers enterprise-grade concurrency, high throughput, and low-latency agent orchestration on low-cost hardware.

## ⚡ BYOK Hybrid Mode: Frontier Reasoning Without IP Leaks or SaaS Markups

> **Frontier AI reasoning without leaking your IP—or paying SaaS token markups.**

Most AI developer tools force a bad trade-off: send sensitive code and business logic to third-party cloud servers at a steep markup, or settle for small local models that stall on complex engineering tasks. **JVMAI** (powered by the **OpenTron Java 21 runtime**) eliminates that compromise with **BYOK Hybrid Mode**:

- 🔑 **Bring Your Own Keys (Zero Markup, Zero Lock-In):** Plug in your own **Anthropic** and **Google Gemini** API keys directly. Keys are encrypted at rest on your machine—never routed through a middleman proxy.
- 🛡️ **CJAE Confidential Scrubbing Before Cloud Egress:** Before any complex prompt escalates to a cloud model, the **Confidential AI Engine (CJAE)** scans, redacts sensitive identifiers and secrets, and enforces workspace boundary rules—keeping raw business logic and proprietary alpha on your device.
- 💸 **Prompt-Cached Cost Savings + Local Offloading (Up to 80–90% Lower Spend):** Routine classification, triage, and straightforward coding run free on preloaded local Ollama models (`Qwen3:4b`, `Qwen2.5-Coder:7b`, `DeepSeek-R1:8b`, `Gemma3:4b`). Only `COMPLEX` and `EXTREME` tasks escalate to frontier cloud models—using **prompt caching** and **bounded single-pass execution** (no runaway agent retry loops).

---

### 🔄 How a Request Flows in BYOK Hybrid Mode

```text
[Prompt] ──▶ 1. Local Triage (Qwen3:4b @ $0)
                 ├── SIMPLE ───────────▶ 2. Local Ollama Execution (100% On-Device, $0 Token Cost)
                 └── COMPLEX / EXTREME ─▶ 3. CJAE Scrubbing & Redaction (Secrets & Identifiers Stripped)
                                              └──▶ 4. Prompt-Cached Single-Pass Cloud Call (Anthropic / Gemini)
                                                        └──▶ 5. Local AES-256-GCM Telemetry & Cost Audit Log
```
## Anthropic’s $300M Opaque Acquisition Validated Confidential AI. JVMAI Is the Next Engineering Leap.

Anthropic’s **$300M** acquisition of Opaque Systems proved one thing beyond doubt: hardware-enforced Confidential AI is now enterprise-critical.

But look at how that $300M architecture was built: a **10-year** engineering marathon stretching back to UC Berkeley’s RISELab—stitching together C++, Scala, Rust, Go, and Python just to get AI workloads running securely inside Trusted Execution Environments (TEEs).

**JVMAI (powered by CJAE)** is a revolutionary leap forward. Instead of a decade-old, five-language patchwork, JVMAI delivers silicon-level TEE protection—and pushes even further—in **pure Java 21**, with zero C++ or Rust bridges.

What took Opaque 10 years of heavy systems engineering to assemble, JVMAI executes natively on the modern JVM:

- ⚙️ **Core Architecture**
  - **Opaque (10-Year Build):** C++, Scala, Rust, Go & Python
  - **JVMAI / CJAE:** Pure Java 21 (Project Panama FFM + Virtual Threads)
- 🔒 **Silicon-Level TEEs**
  - **Opaque:** Intel SGX/TDX & NVIDIA Confidential Computing
  - **JVMAI / CJAE:** AWS Nitro Enclaves & GCP Confidential Space (AMD SEV & Intel TDX)
- ⚡ **Direct Hardware Syscalls**
  - **Opaque:** Heavy C++ / Rust SDK bridges
  - **JVMAI / CJAE:** Direct `/dev/nsm` & `AF_VSOCK` syscalls from Java—talking straight to the hardware
- 🧹 **Memory Zeroization**
  - **Opaque:** Enclave-isolated RAM
  - **JVMAI / CJAE:** Enclave RAM + off-heap `MemorySegment` zeroization (`fill(0)`)—zero plaintext left lingering on the heap
- 🚀 **Where JVMAI Goes Beyond Opaque**
  - **Opaque:** Complex custom SDKs & Python/Spark pipelines
  - **JVMAI / CJAE:** One-annotation `@ConfidentialAI` Spring Boot guard, hybrid ONNX/rule PII gateway & single-use OIDC AES-256-GCM contexts
- 📊 **AI & RAG Workloads**
  - **Opaque:** Encrypted Spark & XGBoost
  - **JVMAI / CJAE:** Off-heap vector RAG indexing with zero serialization overhead

Anthropic’s $300M exit validated the market. **JVMAI** redefines how it’s built—proving that revolutionary engineering on Java 21 replaces 10 years of C++ and Rust complexity with a single, unified runtime that speaks directly to the silicon.


### Project docs

- [Executive summary](EXECUTIVE_SUMMARY.md)
- [Developer architecture diagram](DEVELOPER_ARCHITECTURE.md)
- [REST API reference](API_REFERENCE.md)

---

## 🏗️ Architecture & Core Mechanics

Open Tron replaces fragile, unoptimized prototyping scripts with a deterministic, decoupled, and highly concurrent AI agent runtime.

<p align="center">
  <img
    src="assets/architecture-overview.svg"
    alt="Open Tron Architecture Overview - Java 21 Virtual Threads and PostgreSQL Agent Engine"
  >
</p>

### 1. The Core Flaw of the Mainstream AI Hype Stack

Modern AI frameworks predominantly rely on Python runtimes (e.g., FastAPI, LangChain, CrewAI). As multi-agent systems scale in production, critical bottlenecks emerge:

- **Process Multiplication:** Scaling concurrency forces new worker processes to fork, cloning runtime environments and consuming RAM.
- **Infrastructure Sprawl:** Handling background agent tasks requires external Redis brokers, Celery instances, and complex queue management.
- **Operational Overhead:** More infrastructure services increase memory footprint, CPU utilization, and cloud compute expenses.

### 2. The Open Tron Solution

Instead of patching runtime bottlenecks with extra cloud infrastructure, **Open Tron** executes agent orchestration natively on the modern JVM.

By leveraging **Java 21 Virtual Threads**, **Spring Boot**, and **PostgreSQL** with strongly typed contracts, Open Tron achieves massive multi-agent concurrency on modest server setups.

---

## 💰 Economic Reality: Hardware Saturation vs. Infrastructure Expansion

<p align="center">
  <img
    src="assets/economic-comparison.svg"
    alt="Economic Comparison: Python AI Frameworks vs Open Tron Java Architecture"
  >
</p>

### 📉 Cost & Performance Architecture Comparison

| Metric | Python Frameworks *(LangChain / CrewAI / FastAPI)* | Open Tron *(Java 21 / Spring Boot / Postgres)* |
| :--- | :--- | :--- |
| **Memory Utilization** | **High Overhead:** Forked worker processes duplicate runtimes and rapidly increase memory consumption. | **High Density:** 10,000+ concurrent tasks share a single JVM footprint with minimal memory growth. |
| **API & I/O Latency Handling** | **Idle Resource Usage:** Synchronous/blocking calls lock OS threads during LLM token streaming, idling compute capacity. | **Zero-Waste Execution:** Java 21 Virtual Threads unmount during network I/O, allowing hardware to process other tasks. |
| **Task Queueing & Backgrounding** | **External Dependencies:** Requires separate infrastructure (Redis, Celery, RabbitMQ) to manage background tasks. | **In-Process Consolidation:** Full agent workflow orchestration, job queues, and dispatching run natively in one container. |
| **Hardware Lifecycle ROI** | **Premature Horizontal Scaling:** Runtimes hit resource limits early, requiring immediate node expansion. | **Maximum Hardware Saturation:** Fully utilizes server CPU/RAM before horizontal scaling is necessary. |
| **Type Safety & Reliability** | **Runtime Type Errors:** Dynamic typing issues surface mid-execution during costly LLM API runs. | **Compile-Time Safety:** Strongly typed Java contracts catch payload formatting bugs before calling paid LLM APIs. |

---

## 📊 Benchmarks & Proof of Performance

Detailed performance data, stress tests, and hardware comparisons are available in our executive summary:  
👉 [Read the Open Tron Benchmark Report (PDF)](https://github.com/open-tron-ai/OpenTron/blob/main/benchmarks/OpenTron_Benchmark_Executive_Summary.pdf)

---

## 📄 License

This repository is source-available.

The code is publicly visible for evaluation and review purposes only. No rights are granted to use, modify, distribute, or commercialize this software without explicit written permission from the author.

© 2026 Ermis & Roxana. All Rights Reserved.
