import mongoose, { Schema, Document, Model } from "mongoose";

export type CompraType = "buy" | "transfer_in" | "transfer_out";

export interface ICompra extends Document {
  username: string;
  walletPublicKey: string;
  bonoId: string;          // referencia a Bono._id
  bondMintAddress: string;
  quantity: number;
  pricePerBond: number;    // en EUR
  txSignature: string;
  type: CompraType;
  counterpartyPublicKey?: string; // en transferencias
  createdAt: Date;
}

const CompraSchema = new Schema<ICompra>(
  {
    username: { type: String, required: true, index: true },
    walletPublicKey: { type: String, required: true },
    bonoId: { type: String, required: true, index: true },
    bondMintAddress: { type: String, required: true },
    quantity: { type: Number, required: true },
    pricePerBond: { type: Number, required: true },
    txSignature: { type: String, required: true },
    type: { type: String, enum: ["buy", "transfer_in", "transfer_out"], required: true },
    counterpartyPublicKey: { type: String },
  },
  { timestamps: true }
);

const Compra: Model<ICompra> =
  mongoose.models.Compra ?? mongoose.model<ICompra>("Compra", CompraSchema);

export default Compra;
