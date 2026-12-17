package org.opentron.backend.security.confidential.pqc;

import static org.junit.jupiter.api.Assertions.assertArrayEquals;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.io.IOException;
import java.io.InputStream;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.security.MessageDigest;
import java.time.Instant;
import java.util.Arrays;
import java.util.HexFormat;

import org.junit.jupiter.api.Test;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ObjectNode;
import org.opentron.backend.security.confidential.ConfidentialSegment;

class MlKem1024AcvpVerificationTest {
    private static final ObjectMapper MAPPER = new ObjectMapper();
    private static final HexFormat HEX = HexFormat.of();
    private static final String VECTORS = "acvp/ml-kem-1024/";

    @Test
    void verifiesAcvpVectorsAndWritesAuditManifest() throws Exception {
        int keyGenPassed = verifyKeyGen();
        int encapDecapPassed = verifyEncapDecap();
        boolean zeroizationVerified = verifyOffHeapZeroization();

        assertEquals(25, keyGenPassed);
        assertEquals(87, encapDecapPassed);
        writeAuditManifest(keyGenPassed, encapDecapPassed, zeroizationVerified);
    }

    @Test
    void randomizedPublicOperationsRoundTrip() {
        MlKem1024OffHeapEngine.KeyPair keyPair = MlKem1024OffHeapEngine.keyGen();
        MlKem1024OffHeapEngine.Encapsulation encapsulation =
                MlKem1024OffHeapEngine.encapsulate(keyPair.ek());
        byte[] expectedSecret = encapsulation.sharedSecret();
        byte[] actualSecret = MlKem1024OffHeapEngine.decapsulate(
                keyPair.dk(), encapsulation.ciphertext());
        try {
            assertArrayEquals(expectedSecret, actualSecret);
        } finally {
            Arrays.fill(keyPair.dk(), (byte) 0);
            Arrays.fill(expectedSecret, (byte) 0);
            Arrays.fill(actualSecret, (byte) 0);
            Arrays.fill(encapsulation.ciphertext(), (byte) 0);
        }
    }

    private static int verifyKeyGen() throws Exception {
        JsonNode promptGroups = readVectors(
                "ML-KEM-keyGen-FIPS203/prompt.json").get("testGroups");
        JsonNode expectedGroups = readVectors(
                "ML-KEM-keyGen-FIPS203/expectedResults.json").get("testGroups");
        int passed = 0;

        for (int groupIndex = 0; groupIndex < promptGroups.size(); groupIndex++) {
            JsonNode group = promptGroups.get(groupIndex);
            if (!"ML-KEM-1024".equals(group.path("parameterSet").asText())) {
                continue;
            }
            JsonNode tests = group.get("tests");
            JsonNode expectedTests = expectedGroups.get(groupIndex).get("tests");
            assertEquals(tests.size(), expectedTests.size(), "KeyGen group test count");

            for (int testIndex = 0; testIndex < tests.size(); testIndex++) {
                JsonNode test = tests.get(testIndex);
                JsonNode expected = expectedTests.get(testIndex);
                byte[] d = HEX.parseHex(test.get("d").asText());
                byte[] z = HEX.parseHex(test.get("z").asText());
                byte[] expectedEk = HEX.parseHex(expected.get("ek").asText());
                byte[] expectedDk = HEX.parseHex(expected.get("dk").asText());
                MlKem1024OffHeapEngine.KeyPair actual =
                        MlKem1024OffHeapEngine.keyGenDeterministic(d, z);
                try {
                    int tcId = test.get("tcId").asInt();
                    assertArrayEquals(expectedEk, actual.ek(), "KeyGen ek tcId=" + tcId);
                    assertArrayEquals(expectedDk, actual.dk(), "KeyGen dk tcId=" + tcId);
                    passed++;
                } finally {
                    Arrays.fill(d, (byte) 0);
                    Arrays.fill(z, (byte) 0);
                    Arrays.fill(expectedEk, (byte) 0);
                    Arrays.fill(expectedDk, (byte) 0);
                    Arrays.fill(actual.dk(), (byte) 0);
                }
            }
        }
        return passed;
    }

    private static int verifyEncapDecap() throws Exception {
        JsonNode promptGroups = readVectors(
                "ML-KEM-encapDecap-FIPS203-tr1/prompt.json").get("testGroups");
        JsonNode expectedGroups = readVectors(
                "ML-KEM-encapDecap-FIPS203-tr1/expectedResults.json").get("testGroups");
        int passed = 0;

        for (int groupIndex = 0; groupIndex < promptGroups.size(); groupIndex++) {
            JsonNode group = promptGroups.get(groupIndex);
            if (!"ML-KEM-1024".equals(group.path("parameterSet").asText())) {
                continue;
            }
            String function = group.path("function").asText();
            JsonNode tests = group.get("tests");
            JsonNode expectedTests = expectedGroups.get(groupIndex).get("tests");
            assertEquals(tests.size(), expectedTests.size(), function + " group test count");

            for (int testIndex = 0; testIndex < tests.size(); testIndex++) {
                JsonNode test = tests.get(testIndex);
                JsonNode expected = expectedTests.get(testIndex);
                int tcId = test.get("tcId").asInt();

                switch (function) {
                    case "encapsulation" -> {
                        byte[] ek = HEX.parseHex(test.get("ek").asText());
                        byte[] m = HEX.parseHex(test.get("m").asText());
                        byte[] expectedCiphertext = HEX.parseHex(expected.get("c").asText());
                        byte[] expectedSecret = HEX.parseHex(expected.get("k").asText());
                        MlKem1024OffHeapEngine.Encapsulation actual =
                                MlKem1024OffHeapEngine.encapsulateDeterministic(ek, m);
                        try {
                            assertArrayEquals(expectedCiphertext, actual.ciphertext(),
                                    "Encapsulation ciphertext tcId=" + tcId);
                            assertArrayEquals(expectedSecret, actual.sharedSecret(),
                                    "Encapsulation shared secret tcId=" + tcId);
                            passed++;
                        } finally {
                            Arrays.fill(m, (byte) 0);
                            Arrays.fill(expectedCiphertext, (byte) 0);
                            Arrays.fill(expectedSecret, (byte) 0);
                            Arrays.fill(actual.sharedSecret(), (byte) 0);
                        }
                    }
                    case "decapsulation" -> {
                        byte[] dk;
                        if (test.has("dk")) {
                            dk = HEX.parseHex(test.get("dk").asText());
                        } else {
                            byte[] d = HEX.parseHex(test.get("d").asText());
                            byte[] z = HEX.parseHex(test.get("z").asText());
                            try {
                                dk = MlKem1024OffHeapEngine.keyGenDeterministic(d, z).dk();
                            } finally {
                                Arrays.fill(d, (byte) 0);
                                Arrays.fill(z, (byte) 0);
                            }
                        }
                        byte[] ciphertext = HEX.parseHex(test.get("c").asText());
                        byte[] expectedSecret = HEX.parseHex(expected.get("k").asText());
                        byte[] actualSecret = MlKem1024OffHeapEngine.decapsulate(dk, ciphertext);
                        try {
                            assertArrayEquals(expectedSecret, actualSecret,
                                    "Decapsulation shared secret tcId=" + tcId);
                            passed++;
                        } finally {
                            Arrays.fill(dk, (byte) 0);
                            Arrays.fill(ciphertext, (byte) 0);
                            Arrays.fill(expectedSecret, (byte) 0);
                            Arrays.fill(actualSecret, (byte) 0);
                        }
                    }
                    case "encapsulationKeyCheck" -> {
                        byte[] ek = HEX.parseHex(test.get("ek").asText());
                        try {
                            assertEquals(expected.path("testPassed").asBoolean(),
                                    MlKem1024OffHeapEngine.encapsulationKeyCheck(ek),
                                    "Encapsulation key check tcId=" + tcId);
                            passed++;
                        } finally {
                            Arrays.fill(ek, (byte) 0);
                        }
                    }
                    case "decapsulationKeyCheck" -> {
                        byte[] dk = HEX.parseHex(test.get("dk").asText());
                        try {
                            assertEquals(expected.path("testPassed").asBoolean(),
                                    MlKem1024OffHeapEngine.decapsulationKeyCheck(dk),
                                    "Decapsulation key check tcId=" + tcId);
                            passed++;
                        } finally {
                            Arrays.fill(dk, (byte) 0);
                        }
                    }
                    default -> throw new AssertionError("Unexpected ACVP function: " + function);
                }
            }
        }
        return passed;
    }

    private static boolean verifyOffHeapZeroization() {
        try (ConfidentialSegment segment =
                ConfidentialSegment.allocate(3_168)) {
            segment.memory().fill((byte) 0xa5);
            segment.zeroize();
            for (long offset = 0; offset < segment.byteSize(); offset++) {
                assertEquals((byte) 0, segment.readByte(offset),
                        "Confidential segment byte " + offset);
            }
        }
        return true;
    }

    private static JsonNode readVectors(String relativePath) throws IOException {
        String resource = VECTORS + relativePath;
        try (InputStream input = MlKem1024AcvpVerificationTest.class
                .getClassLoader().getResourceAsStream(resource)) {
            assertNotNull(input, "Missing ACVP resource: " + resource);
            return MAPPER.readTree(input);
        }
    }

    private static void writeAuditManifest(
            int keyGenPassed, int encapDecapPassed, boolean zeroized) throws Exception {
        ObjectNode manifest = MAPPER.createObjectNode();
        manifest.put("standard", "FIPS-203-ML-KEM-1024");
        manifest.put("corpus", "NIST-ACVP-Server-tr1");
        manifest.put("timestampUtc", Instant.now().toString());
        manifest.put("keyGenVectorsPassed", keyGenPassed);
        manifest.put("encapDecapVectorsPassed", encapDecapPassed);
        manifest.put("offHeapZeroizationVerified", zeroized);
        manifest.put("javaVersion", System.getProperty("java.version"));
        manifest.put("jvmVendor", System.getProperty("java.vm.vendor"));
        manifest.put("osArch", System.getProperty("os.arch"));
        manifest.put("osName", System.getProperty("os.name"));

        String unsignedJson = MAPPER.writerWithDefaultPrettyPrinter()
                .writeValueAsString(manifest);
        byte[] digest = MessageDigest.getInstance("SHA-256")
                .digest(unsignedJson.getBytes(StandardCharsets.UTF_8));
        manifest.put("sha256ProofDigest", HEX.formatHex(digest));
        Arrays.fill(digest, (byte) 0);

        Path output = Path.of("target", "acvp");
        Files.createDirectories(output);
        String finalJson = MAPPER.writerWithDefaultPrettyPrinter()
                .writeValueAsString(manifest);
        Files.writeString(output.resolve("ml-kem-1024-verification-manifest.json"), finalJson);
        System.out.println(finalJson);
    }
}
