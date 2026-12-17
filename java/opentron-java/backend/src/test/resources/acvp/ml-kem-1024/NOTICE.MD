NIST ACVP FIPS 203 (ML-KEM-1024) Self-Verification Notice

• Test Vectors Source: Unmodified ML-KEM-keyGen-FIPS203 and ML-KEM-encapDecap-FIPS203-tr1 JSON files sourced from the National Institute of Standards and Technology (NIST) ACVP-Server repository (usnistgov/ACVP-Server).
• Verification Scope: Self-verified by OpenTron JVMAI on December 17, 2026 (25/25 KeyGen vectors passed, 87/87 Encap/Decap/KeyCheck vectors passed).
• Implementation Architecture: Cryptographic primitives execute via Bouncy Castle 1.80 (bcpkix-jdk18on) with immediate transient heap array wiping and Project Panama ConfidentialSegment off-heap memory zeroization.
• Disclaimer: This artifact represents a deterministic self-verification against public NIST test vectors and does not constitute an official NIST CAVP or CMVP accredited laboratory validation.