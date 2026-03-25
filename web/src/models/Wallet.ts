import mongoose, { Schema, Document, Model } from "mongoose";

export interface IWallet extends Document {
  username: string;
  name: string;
  publicKey: string;
  encryptedPrivateKey: string; // formato "salt:iv:authTag:data" (AES-256-GCM)
  createdAt: Date;
}

const WalletSchema = new Schema<IWallet>(
  {
    username: { type: String, required: true, index: true },
    name: { type: String, required: true },
    publicKey: { type: String, required: true, unique: true },
    encryptedPrivateKey: { type: String, required: true },
  },
  { timestamps: true }
);

const Wallet: Model<IWallet> =
  mongoose.models.Wallet ?? mongoose.model<IWallet>("Wallet", WalletSchema);

export default Wallet;
