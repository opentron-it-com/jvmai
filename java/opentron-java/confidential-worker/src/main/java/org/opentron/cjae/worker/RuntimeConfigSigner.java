package org.opentron.cjae.worker;

import java.nio.file.Files;
import java.nio.file.Path;
import java.security.KeyPair;
import java.security.KeyPairGenerator;
import java.security.PrivateKey;
import java.security.PublicKey;
import java.security.Security;
import java.security.Signature;
import java.util.Arrays;

import org.bouncycastle.jce.provider.BouncyCastleProvider;
import org.bouncycastle.openssl.PEMKeyPair;
import org.bouncycastle.openssl.PEMParser;
import org.bouncycastle.openssl.jcajce.JcaPEMKeyConverter;
import org.bouncycastle.openssl.jcajce.JcaPEMWriter;

/** ML-DSA-65 CLI for measured runtime configuration. */
public final class RuntimeConfigSigner {
    private static final String ALGORITHM = "ML-DSA-65";
    private static final String PROVIDER = "BC";

    static {
        if (Security.getProvider(PROVIDER) == null) {
            Security.addProvider(new BouncyCastleProvider());
        }
    }

    private RuntimeConfigSigner() {}

    public static void main(String[] args) throws Exception {
        if (args.length == 0) throw new IllegalArgumentException("Operation required.");
        switch (args[0]) {
            case "generate" -> {
                requireArgs(args, 3);
                KeyPairGenerator generator = KeyPairGenerator.getInstance(ALGORITHM, PROVIDER);
                KeyPair pair = generator.generateKeyPair();
                writePem(Path.of(args[1]), pair.getPrivate());
                writePem(Path.of(args[2]), pair.getPublic());
            }
            case "check-public" -> {
                requireArgs(args, 2);
                loadPublic(Path.of(args[1]));
            }
            case "sign" -> {
                requireArgs(args, 4);
                PrivateKey key = loadPrivate(Path.of(args[1]));
                requireAlgorithm(key.getAlgorithm());
                byte[] message = Files.readAllBytes(Path.of(args[2]));
                try {
                    Signature signer = Signature.getInstance(ALGORITHM, PROVIDER);
                    signer.initSign(key);
                    signer.update(message);
                    Files.write(Path.of(args[3]), signer.sign());
                } finally {
                    Arrays.fill(message, (byte) 0);
                }
            }
            case "verify" -> {
                requireArgs(args, 4);
                PublicKey key = loadPublic(Path.of(args[1]));
                byte[] message = Files.readAllBytes(Path.of(args[2]));
                byte[] signature = Files.readAllBytes(Path.of(args[3]));
                try {
                    Signature verifier = Signature.getInstance(ALGORITHM, PROVIDER);
                    verifier.initVerify(key);
                    verifier.update(message);
                    if (!verifier.verify(signature)) {
                        throw new SecurityException("ML-DSA signature is invalid.");
                    }
                } finally {
                    Arrays.fill(message, (byte) 0);
                    Arrays.fill(signature, (byte) 0);
                }
            }
            default -> throw new IllegalArgumentException("Unsupported operation.");
        }
    }

    private static PrivateKey loadPrivate(Path path) throws Exception {
        try (PEMParser parser = new PEMParser(Files.newBufferedReader(path))) {
            Object value = parser.readObject();
            JcaPEMKeyConverter converter = new JcaPEMKeyConverter().setProvider(PROVIDER);
            if (value instanceof PEMKeyPair pair) return converter.getKeyPair(pair).getPrivate();
            if (value instanceof org.bouncycastle.asn1.pkcs.PrivateKeyInfo info) {
                return converter.getPrivateKey(info);
            }
            throw new IllegalArgumentException("Unsupported ML-DSA private PEM key.");
        }
    }

    private static PublicKey loadPublic(Path path) throws Exception {
        try (PEMParser parser = new PEMParser(Files.newBufferedReader(path))) {
            Object value = parser.readObject();
            if (!(value instanceof org.bouncycastle.asn1.x509.SubjectPublicKeyInfo info)) {
                throw new IllegalArgumentException("Unsupported ML-DSA public PEM key.");
            }
            PublicKey key = new JcaPEMKeyConverter().setProvider(PROVIDER).getPublicKey(info);
            requireAlgorithm(key.getAlgorithm());
            return key;
        }
    }

    private static void writePem(Path path, Object key) throws Exception {
        Path parent = path.toAbsolutePath().getParent();
        if (parent != null) Files.createDirectories(parent);
        try (JcaPEMWriter writer = new JcaPEMWriter(Files.newBufferedWriter(path))) {
            writer.writeObject(key);
        }
    }

    private static void requireAlgorithm(String algorithm) {
        if (!ALGORITHM.equalsIgnoreCase(algorithm)) {
            throw new IllegalArgumentException("Only ML-DSA-65 keys are accepted.");
        }
    }

    private static void requireArgs(String[] args, int count) {
        if (args.length != count) throw new IllegalArgumentException("Invalid arguments.");
    }
}
