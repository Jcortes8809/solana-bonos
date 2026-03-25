/**
 * Inicializa el programa Solana Bonos (bond_config, mints, treasury).
 * Ejecutar después de cada re-despliegue:
 *   yarn ts-node scripts/init-program.ts
 */
import * as anchor from "@coral-xyz/anchor";
import { AnchorProvider, Wallet } from "@coral-xyz/anchor";
import { Connection, Keypair, PublicKey } from "@solana/web3.js";
import { readFileSync } from "fs";
import { homedir } from "os";
import path from "path";

const IDL = JSON.parse(
  readFileSync(path.join(__dirname, "../target/idl/solana_bonos.json"), "utf8")
);

async function main() {
  const connection = new Connection("http://127.0.0.1:8899", "confirmed");
  const rawKey = JSON.parse(
    readFileSync(path.join(homedir(), ".config/solana/id.json"), "utf8")
  ) as number[];
  const keypair = Keypair.fromSecretKey(Uint8Array.from(rawKey));

  const wallet = new Wallet(keypair);
  const provider = new AnchorProvider(connection, wallet, {
    commitment: "confirmed",
  });
  anchor.setProvider(provider);

  const programId = new PublicKey(IDL.address);
  const program = new anchor.Program(IDL as anchor.Idl, provider);

  const [bondConfigPDA] = PublicKey.findProgramAddressSync(
    [Buffer.from("bond_config")],
    programId
  );

  // Verificar si ya está inicializado
  const existing = await connection.getAccountInfo(bondConfigPDA);
  if (existing) {
    console.log("✓ El programa ya está inicializado. bond_config:", bondConfigPDA.toBase58());
    return;
  }

  console.log("Inicializando programa...");
  console.log("Authority:", keypair.publicKey.toBase58());

  const tx = await program.methods
    .initializeBond(true) // skip_time_checks = true para entorno de desarrollo
    .accounts({
      authority: keypair.publicKey,
    } as never)
    .rpc();

  console.log("✓ Programa inicializado. Tx:", tx);
  console.log("bond_config:", bondConfigPDA.toBase58());

  const [eurocoinMint] = PublicKey.findProgramAddressSync(
    [Buffer.from("eurocoin_mint")],
    programId
  );
  const [bondMint] = PublicKey.findProgramAddressSync(
    [Buffer.from("bond_mint")],
    programId
  );
  const [treasury] = PublicKey.findProgramAddressSync(
    [Buffer.from("treasury")],
    programId
  );
  console.log("eurocoin_mint:", eurocoinMint.toBase58());
  console.log("bond_mint    :", bondMint.toBase58());
  console.log("treasury     :", treasury.toBase58());
}

main().catch(console.error);
