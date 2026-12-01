import mongoose, { Schema, type Model } from 'mongoose';
import { APP_LANGUAGES, type AppLanguage } from '@/lib/language';

interface AccountPreference {
  _id: string;
  language: AppLanguage;
}

const schema = new Schema<AccountPreference>({
  _id: { type: String, required: true },
  language: { type: String, enum: APP_LANGUAGES, required: true },
});

export const UserPreference: Model<AccountPreference> =
  mongoose.models.UserPreference || mongoose.model<AccountPreference>('UserPreference', schema);
