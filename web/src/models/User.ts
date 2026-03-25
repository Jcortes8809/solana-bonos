import mongoose, { Schema, Document, Model } from "mongoose";

export interface IUser extends Document {
  username: string;
  createdAt: Date;
}

const UserSchema = new Schema<IUser>(
  { username: { type: String, required: true, unique: true, lowercase: true, trim: true } },
  { timestamps: true }
);

const User: Model<IUser> =
  mongoose.models.User ?? mongoose.model<IUser>("User", UserSchema);

export default User;
