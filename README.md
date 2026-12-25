
<p align="center">
  <img
    src="assets/OpenTron_Horizontal_Logo.png"
    alt="Open Tron - Stateful Multi-Agent AI Orchestrator for Java"
    width="450">
</p>

<h1 align="center">JVMAI powered by Open Tron <a href="https://github.com/opentron-it-com/jvmai/actions/workflows/scorecard.yml"><img src="https://github.com/opentron-it-com/jvmai/actions/workflows/scorecard.yml/badge.svg" alt="Scorecard supply-chain security"></a></h1>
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


Verified Research & Benchmarks 
---
[![Scorecard supply-chain security](https://github.com/opentron-it-com/jvmai/actions/workflows/scorecard.yml/badge.svg)](https://github.com/opentron-it-com/jvmai/actions/workflows/scorecard.yml)
---

## 🏆 Independent Scientific & Cryptographic Verification

Every architectural claim behind **JVMAI** is backed by reproducible, open-access verification certificates archived on **CERN Zenodo**:

| Verification Pillar | Domain & Achievement | CERN Zenodo DOI |
| :--- | :--- | :--- |
| **🏆 OEIS A391159 World Record Row `n = 8`** | **Computational Algebra Milestone (1954 Frontier):** Synthesized, audited, and ran a zero-dependency Java 21 solver extending OEIS A391159 to order 8 — classifying all **3,684,030,417** non-isomorphic semigroups by center size across 20 threads (`3` OEIS checksums verified). | [![DOI](https://zenodo.org/badge/DOI/10.5281/zenodo.25624984.svg)](https://doi.org/10.5281/zenodo.25624984) |
| **🛡️ NIST ACVP FIPS 203** | **Post-Quantum Cryptography:** Verified quantum-resistant **ML-KEM-1024** key encapsulation and Java 21 Project Panama off-heap memory zeroization against official NIST ACVP test vectors. | [![DOI](https://zenodo.org/badge/DOI/10.5281/zenodo.25624984.svg)](https://doi.org/10.5281/zenodo.25624984) |
| **📐 Erdős Problem #778** | **Automated Formal Strategy Proof:** Deterministic winning strategy certificates synthesized, formally audited, and verified locally via JVMAI's multi-agent engine with zero telemetry. | [![DOI](https://zenodo.org/badge/DOI/10.5281/zenodo.25624984.svg)](https://doi.org/10.5281/zenodo.25624984) |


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

# Open Tron & CJAE (`jvmai`)

**Zero-Leak Confidential AI & High-Density Agent Runtime for Java 21 & Spring Boot.**

Run stateful multi-agent workflows and call frontier LLMs (Anthropic, Gemini, or local Ollama) without exposing PII, source code, or regulated payloads. Built natively on **Java 21**, **Project Panama (FFM)**, and **PostgreSQL**—with direct hardware syscalls into Trusted Execution Environments (TEEs) and zero C++/Rust native bridges.

---

## Why Regulated Java Teams Use Open Tron

Enterprise engineering teams in banking, insurance, and healthcare already run mission-critical workloads on the JVM—but existing AI agent frameworks force them to deploy fragile Python sidecars, manage external Redis/Celery queues, and risk leaking sensitive data to external model APIs.

Open Tron brings confidential AI orchestration directly into your existing Spring Boot stack:

* **One-Annotation PII & Secret Scrubbing (`@ConfidentialAI`):** Automatically detect, redact, and tokenize sensitive identifiers on-device using a hybrid ONNX + rule gateway before any prompt leaves your VPC.
* **Pure Java 21 Hardware TEEs:** Communicates directly with **AWS Nitro Enclaves** and **GCP Confidential Space** (AMD SEV / Intel TDX) via Project Panama FFM syscalls (`/dev/nsm`, `AF_VSOCK`)—eliminating C++, Rust, or JNI wrappers.
* **Off-Heap Memory Zeroization:** Uses Java 21 `MemorySegment` buffers with immediate `fill(0)` zeroization so plaintext secrets and customer records never linger on the JVM heap.
* **High-Density Virtual Thread Concurrency:** Executes 10,000+ concurrent stateful agent tasks inside a single Spring Boot + PostgreSQL deployment using Project Loom virtual threads.
* **Hybrid Local + Cloud Routing (BYOK):** Route routine triage and classification tasks to local Ollama models at $0 token cost, escalating only complex reasoning tasks to your own Anthropic or Gemini keys with prompt caching enabled.

---

## ⚡ 60-Second Quickstart

Spin up the Open Tron orchestrator, PostgreSQL state store, and the CJAE confidential gateway locally using Docker for evaluation:

```bash
git clone https://github.com
cd jvmai
cp .env.example .env
docker compose up -d
```

### Protect Any Spring Boot Service Method

Add `@ConfidentialAI` to any Spring bean to enforce local PII redaction, workspace boundaries, and encrypted audit logging before calling an LLM:

```java
@Service
public class PortfolioRiskService {

    @ConfidentialAI(redaction = Policy.STRICT_PII, enclave = EnclaveMode.AUTO)
    public String analyzeClientReport(String rawTranscript) {
        // Secrets and PII are scrubbed off-heap before reaching Anthropic/Gemini
        return agentOrchestrator.execute("portfolio-risk-agent", rawTranscript);
    }
}
```
---
## 🔌 Full REST API Included

Every capability in Open Tron and CJAE is exposed over a complete REST API, so non-JVM services (Python, TypeScript, Go, .NET, or existing internal gateways) can drive workflows and enforce confidential scrubbing without adopting Java in the caller:

* **Full API Surface:** Complete endpoint documentation, request/response schemas, status codes, and integration examples are provided in [`API_REFERENCE.md`](./API_REFERENCE.md).
* **Drop-In Sidecar or Central Gateway:** Deploy Open Tron once on the JVM and call it over HTTP from any microservice in your VPC while keeping state persistence, virtual-thread concurrency, PII redaction, and TEE execution centralized.
* **Commercial Scope:** Full REST API access is included for evaluation under the 30-day non-production grant and licensed alongside the orchestration engine and CJAE / TEE modules for production use.

---

## 🖥 Desktop Workspace (JVMAI App)

Want to test local multi-agent routing and BYOK hybrid mode on your workstation without deploying a server?

Download the **JVMAI Desktop Orchestrator** for Windows on the [Microsoft Store](https://apps.microsoft.com/detail/9nzpv04k48qd?hl=en-US) or build the Tauri client directly from `/desktop`.

---

## 📄 Licensing & Enterprise Pilots

**Open Tron** and the **Confidential AI Engine (CJAE)** are source-available commercial software.

* **Free Evaluation & Development Grant:** Developers and organizations are granted a royalty-free license to download, compile, and run the software in **non-production environments** (local workstations, CI/CD testing, and internal Proof-of-Concepts) for up to 30 days.
* **Commercial Production License Required:** Any production deployment, internal commercial use, or integration into customer-facing products—including both the **Open Tron Orchestration Engine** and **CJAE / TEE modules**—requires a paid Commercial License.
* **Restrictions:** You may not redistribute, sublicense, or offer Open Tron or CJAE as a hosted or managed service.

**Ready for a Proof-of-Concept or Production Quote?**
We offer **guided 30-day enterprise pilots** with direct engineering support. Contact `ciorica.roxana@gmail.com` or visit [opentron.it.com](https://opentron.it.com) for inquiries.

© 2026 Ermis & Roxana. All Rights Reserved.
