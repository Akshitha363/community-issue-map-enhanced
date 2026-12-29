import { User, hashPassword, IUser } from '../models/User';
import { ApiError } from '../utils/ApiError';
import { signAccessToken } from '../utils/jwt';

export interface AuthResult {
  user: ReturnType<typeof formatUser>;
  token: string;
}

export function formatUser(user: IUser) {
  return {
    id: String(user._id),
    name: user.name,
    email: user.email,
    role: user.role,
    neighborhood: user.neighborhood || '',
    phone: user.phone || '',
    isActive: user.isActive,
    notificationPrefs: {
      issueUpdates: user.notificationPrefs?.issueUpdates ?? true,
      areaAlerts: user.notificationPrefs?.areaAlerts ?? true,
      moderationAlerts: user.notificationPrefs?.moderationAlerts ?? true
    },
    createdAt: user.createdAt,
    updatedAt: user.updatedAt
  };
}

export async function registerUser(input: {
  name: string;
  email: string;
  password: string;
  neighborhood?: string;
  phone?: string;
}): Promise<AuthResult> {
  const normalizedEmail = input.email.trim().toLowerCase();
  const existing = await User.findOne({ email: normalizedEmail });
  if (existing) {
    throw ApiError.conflict('An account with this email already exists', 'EMAIL_EXISTS');
  }

  const passwordHash = await hashPassword(input.password);

  // Never trust client-supplied roles: self-registration always creates a resident account
  const user = await User.create({
    name: input.name.trim(),
    email: normalizedEmail,
    passwordHash,
    role: 'resident',
    neighborhood: input.neighborhood?.trim() || undefined,
    phone: input.phone?.trim() || undefined
  });

  const token = signAccessToken({
    sub: String(user._id),
    role: user.role,
    email: user.email
  });

  return { user: formatUser(user), token };
}

export async function loginUser(input: { email: string; password: string }): Promise<AuthResult> {
  const normalizedEmail = input.email.trim().toLowerCase();
  const user = await User.findOne({ email: normalizedEmail }).select('+passwordHash');
  if (!user || !user.isActive) {
    throw ApiError.unauthorized('Invalid email or password');
  }

  const valid = await user.comparePassword(input.password);
  if (!valid) {
    throw ApiError.unauthorized('Invalid email or password');
  }

  const token = signAccessToken({
    sub: String(user._id),
    role: user.role,
    email: user.email
  });

  return { user: formatUser(user), token };
}

export async function getUserProfile(userId: string) {
  const user = await User.findById(userId);
  if (!user) throw ApiError.notFound('User not found');
  return formatUser(user);
}

export async function updateUserProfile(
  userId: string,
  input: { name?: string; neighborhood?: string; phone?: string }
) {
  const updates: Record<string, string | undefined> = {};
  if (input.name !== undefined) updates.name = input.name.trim();
  if (input.neighborhood !== undefined) updates.neighborhood = input.neighborhood.trim();
  if (input.phone !== undefined) updates.phone = input.phone.trim();

  const user = await User.findByIdAndUpdate(userId, { $set: updates }, { new: true, runValidators: true });
  if (!user) throw ApiError.notFound('User not found');
  return formatUser(user);
}

export async function changeUserPassword(
  userId: string,
  currentPassword: string,
  newPassword: string
): Promise<void> {
  const user = await User.findById(userId).select('+passwordHash');
  if (!user) throw ApiError.notFound('User not found');

  const matches = await user.comparePassword(currentPassword);
  if (!matches) {
    throw ApiError.badRequest('Current password is incorrect');
  }

  user.passwordHash = await hashPassword(newPassword);
  await user.save();
}

export async function listCoordinators() {
  const users = await User.find({ role: 'coordinator', isActive: true })
    .select('name email neighborhood role')
    .sort({ name: 1 });
  return users.map((u) => ({
    id: String(u._id),
    name: u.name,
    email: u.email,
    neighborhood: u.neighborhood || '',
    role: u.role
  }));
}

export async function updateNotificationPrefs(
  userId: string,
  prefs: { issueUpdates?: boolean; areaAlerts?: boolean; moderationAlerts?: boolean }
) {
  const setObj: Record<string, boolean> = {};
  if (prefs.issueUpdates !== undefined) setObj['notificationPrefs.issueUpdates'] = prefs.issueUpdates;
  if (prefs.areaAlerts !== undefined) setObj['notificationPrefs.areaAlerts'] = prefs.areaAlerts;
  if (prefs.moderationAlerts !== undefined) {
    setObj['notificationPrefs.moderationAlerts'] = prefs.moderationAlerts;
  }
  const user = await User.findByIdAndUpdate(userId, { $set: setObj }, { new: true });
  if (!user) throw ApiError.notFound('User not found');
  return formatUser(user);
}
