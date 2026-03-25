import mongoose, { Schema, Document, Model } from "mongoose";

export interface ICouponPayment {
  index: number;       // 0-3
  paidAt: Date;
  markedByUsername: string;
}

export interface IBono extends Document {
  name: string;
  description: string;
  nominalValue: number;      // en EUR (ej. 1000)
  couponRateBps: number;     // puntos básicos (ej. 400 = 4%)
  redemptionRateBps: number; // puntos básicos (ej. 700 = 7%)
  maturityDate: Date;
  totalSupply: number;       // total de bonos emitidos on-chain
  issuerUsername: string;
  issuerPublicKey: string;
  bondMintAddress: string;   // mint on-chain
  couponPayments: ICouponPayment[];
  createdAt: Date;
}

const BonoSchema = new Schema<IBono>(
  {
    name: { type: String, required: true },
    description: { type: String, default: "" },
    nominalValue: { type: Number, required: true },
    couponRateBps: { type: Number, required: true },
    redemptionRateBps: { type: Number, required: true },
    maturityDate: { type: Date, required: true },
    totalSupply: { type: Number, default: 0 },
    issuerUsername: { type: String, required: true },
    issuerPublicKey: { type: String, required: true },
    bondMintAddress: { type: String, required: true },
    couponPayments: [
      {
        index: Number,
        paidAt: Date,
        markedByUsername: String,
      },
    ],
  },
  { timestamps: true }
);

const Bono: Model<IBono> =
  mongoose.models.Bono ?? mongoose.model<IBono>("Bono", BonoSchema);

export default Bono;
