package org.opentron.backend.security.confidential.pqc;

import java.security.MessageDigest;
import java.security.SecureRandom;
import java.util.Arrays;
import java.util.Objects;

import org.bouncycastle.crypto.AsymmetricCipherKeyPair;
import org.bouncycastle.crypto.SecretWithEncapsulation;
import org.bouncycastle.pqc.crypto.mlkem.MLKEMExtractor;
import org.bouncycastle.pqc.crypto.mlkem.MLKEMGenerator;
import org.bouncycastle.pqc.crypto.mlkem.MLKEMKeyGenerationParameters;
import org.bouncycastle.pqc.crypto.mlkem.MLKEMKeyPairGenerator;
import org.bouncycastle.pqc.crypto.mlkem.MLKEMParameters;
import org.bouncycastle.pqc.crypto.mlkem.MLKEMPrivateKeyParameters;
import org.bouncycastle.pqc.crypto.mlkem.MLKEMPublicKeyParameters;
import org.opentron.backend.security.confidential.ConfidentialSegment;

public final class MlKem1024OffHeapEngine {
    private static final int SEED_BYTES = 32;
    private static final int ENCAPSULATION_KEY_BYTES = 1_568;
    private static final int DECAPSULATION_KEY_BYTES = 3_168;
    private static final int CIPHERTEXT_BYTES = 1_568;
    private static final int POLYNOMIAL_BYTES = 1_536;
    private static final int COEFFICIENT_MODULUS = 3_329;

    private MlKem1024OffHeapEngine() {
    }

    public static KeyPair keyGen() {
        SecureRandom random = new SecureRandom();
        byte[] d = new byte[SEED_BYTES];
        byte[] z = new byte[SEED_BYTES];
        random.nextBytes(d);
        random.nextBytes(z);
        try {
            return keyGenDeterministic(d, z);
        } finally {
            Arrays.fill(d, (byte) 0);
            Arrays.fill(z, (byte) 0);
        }
    }

    static KeyPair keyGenDeterministic(byte[] d, byte[] z) {
        requireLength(d, SEED_BYTES, "d");
        requireLength(z, SEED_BYTES, "z");
        byte[] workingD = d.clone();
        byte[] workingZ = z.clone();
        try {
            MLKEMKeyPairGenerator generator = new MLKEMKeyPairGenerator();
            generator.init(new MLKEMKeyGenerationParameters(
                    new SecureRandom(), MLKEMParameters.ml_kem_1024));
            AsymmetricCipherKeyPair generated = generator.internalGenerateKeyPair(workingD, workingZ);
            MLKEMPublicKeyParameters publicKey = (MLKEMPublicKeyParameters) generated.getPublic();
            MLKEMPrivateKeyParameters privateKey = (MLKEMPrivateKeyParameters) generated.getPrivate();
            return new KeyPair(publicKey.getEncoded(), copyThroughConfidentialMemory(privateKey.getEncoded()));
        } finally {
            Arrays.fill(workingD, (byte) 0);
            Arrays.fill(workingZ, (byte) 0);
        }
    }

    public static Encapsulation encapsulate(byte[] ek) {
        byte[] m = new byte[SEED_BYTES];
        new SecureRandom().nextBytes(m);
        try {
            return encapsulateDeterministic(ek, m);
        } finally {
            Arrays.fill(m, (byte) 0);
        }
    }

    static Encapsulation encapsulateDeterministic(byte[] ek, byte[] m) {
        Objects.requireNonNull(ek, "ek");
        requireLength(m, SEED_BYTES, "m");
        if (!encapsulationKeyCheck(ek)) {
            throw new IllegalArgumentException("Invalid ML-KEM-1024 encapsulation key.");
        }
        byte[] workingM = m.clone();
        try {
            MLKEMPublicKeyParameters publicKey =
                    new MLKEMPublicKeyParameters(MLKEMParameters.ml_kem_1024, ek.clone());
            MLKEMGenerator generator = new MLKEMGenerator(new SecureRandom());
            SecretWithEncapsulation result = generator.internalGenerateEncapsulated(publicKey, workingM);
            byte[] secret = result.getSecret();
            byte[] ciphertext = result.getEncapsulation();
            try {
                return new Encapsulation(ciphertext, copyThroughConfidentialMemory(secret));
            } finally {
                Arrays.fill(secret, (byte) 0);
                try {
                    result.destroy();
                } catch (javax.security.auth.DestroyFailedException exception) {
                    throw new IllegalStateException("Could not clear ML-KEM encapsulation state.", exception);
                }
            }
        } finally {
            Arrays.fill(workingM, (byte) 0);
        }
    }

    public static byte[] decapsulate(byte[] dk, byte[] ciphertext) {
        Objects.requireNonNull(dk, "dk");
        Objects.requireNonNull(ciphertext, "ciphertext");
        if (!decapsulationKeyCheck(dk)) {
            throw new IllegalArgumentException("Invalid ML-KEM-1024 decapsulation key.");
        }
        requireLength(ciphertext, CIPHERTEXT_BYTES, "ciphertext");
        byte[] workingDk = dk.clone();
        byte[] workingCiphertext = ciphertext.clone();
        try {
            MLKEMPrivateKeyParameters privateKey =
                    new MLKEMPrivateKeyParameters(MLKEMParameters.ml_kem_1024, workingDk);
            byte[] secret = new MLKEMExtractor(privateKey).extractSecret(workingCiphertext);
            return copyThroughConfidentialMemory(secret);
        } finally {
            Arrays.fill(workingDk, (byte) 0);
            Arrays.fill(workingCiphertext, (byte) 0);
        }
    }

    static boolean encapsulationKeyCheck(byte[] ek) {
        return ek != null
                && ek.length == ENCAPSULATION_KEY_BYTES
                && hasCanonicalCoefficients(ek, 0, POLYNOMIAL_BYTES);
    }

    static boolean decapsulationKeyCheck(byte[] dk) {
        if (dk == null
                || dk.length != DECAPSULATION_KEY_BYTES
                || !hasCanonicalCoefficients(dk, 0, POLYNOMIAL_BYTES)) {
            return false;
        }

        int encapsulationKeyOffset = POLYNOMIAL_BYTES;
        if (!hasCanonicalCoefficients(dk, encapsulationKeyOffset, POLYNOMIAL_BYTES)) {
            return false;
        }
        try {
            byte[] embeddedEk = Arrays.copyOfRange(
                    dk, encapsulationKeyOffset, encapsulationKeyOffset + ENCAPSULATION_KEY_BYTES);
            byte[] actualHash = MessageDigest.getInstance("SHA3-256").digest(embeddedEk);
            byte[] encodedHash = Arrays.copyOfRange(
                    dk, encapsulationKeyOffset + ENCAPSULATION_KEY_BYTES,
                    encapsulationKeyOffset + ENCAPSULATION_KEY_BYTES + SEED_BYTES);
            try {
                return MessageDigest.isEqual(actualHash, encodedHash);
            } finally {
                Arrays.fill(embeddedEk, (byte) 0);
                Arrays.fill(actualHash, (byte) 0);
                Arrays.fill(encodedHash, (byte) 0);
            }
        } catch (java.security.NoSuchAlgorithmException exception) {
            throw new IllegalStateException("SHA3-256 is unavailable.", exception);
        }
    }

    private static boolean hasCanonicalCoefficients(byte[] encoded, int offset, int length) {
        if (offset < 0 || length < 0 || offset > encoded.length - length || length % 3 != 0) {
            return false;
        }
        for (int index = offset; index < offset + length; index += 3) {
            int first = Byte.toUnsignedInt(encoded[index])
                    | ((Byte.toUnsignedInt(encoded[index + 1]) & 0x0f) << 8);
            int second = (Byte.toUnsignedInt(encoded[index + 1]) >>> 4)
                    | (Byte.toUnsignedInt(encoded[index + 2]) << 4);
            if (first >= COEFFICIENT_MODULUS || second >= COEFFICIENT_MODULUS) {
                return false;
            }
        }
        return true;
    }

    private static byte[] copyThroughConfidentialMemory(byte[] secret) {
        try (ConfidentialSegment confidential = ConfidentialSegment.allocate(secret.length)) {
            confidential.memory().copyFrom(java.lang.foreign.MemorySegment.ofArray(secret));
            Arrays.fill(secret, (byte) 0);
            return confidential.memory().toArray(java.lang.foreign.ValueLayout.JAVA_BYTE);
        } finally {
            Arrays.fill(secret, (byte) 0);
        }
    }

    private static void requireLength(byte[] value, int expectedLength, String name) {
        Objects.requireNonNull(value, name);
        if (value.length != expectedLength) {
            throw new IllegalArgumentException(name + " must be " + expectedLength + " bytes.");
        }
    }

    public record KeyPair(byte[] ek, byte[] dk) {
    }

    public record Encapsulation(byte[] ciphertext, byte[] sharedSecret) {
    }
}
