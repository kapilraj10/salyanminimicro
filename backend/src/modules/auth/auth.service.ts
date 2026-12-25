import { prisma } from "../../config/database";
import { ApiError } from "../../utils/response";
import { hashPassword, verifyPassword } from "../../utils/password";
import { signToken } from "../../utils/jwt";
import type { LoginInput, RegisterInput } from "./auth.validation";

export const publicUserSelect = {
  id: true,
  name: true,
  phone: true,
  email: true,
  role: true,
  isActive: true,
  isSuperAdmin: true,
  createdAt: true,
} as const;

export async function register(input: RegisterInput) {
  const existing = await prisma.user.findFirst({
    where: { OR: [{ phone: input.phone }, ...(input.email ? [{ email: input.email }] : [])] },
  });
  if (existing) throw new ApiError(409, "An account with this phone or email already exists");

  const user = await prisma.user.create({
    data: {
      name: input.name,
      phone: input.phone,
      email: input.email,
      passwordHash: await hashPassword(input.password),
      role: "CUSTOMER",
    },
    select: publicUserSelect,
  });
  return { user, token: signToken({ sub: user.id, role: user.role }) };
}

export async function login({ identifier, password }: LoginInput) {
  const user = await prisma.user.findFirst({
    where: { OR: [{ phone: identifier }, { email: identifier.toLowerCase() }] },
  });
  if (!user || !(await verifyPassword(password, user.passwordHash))) {
    throw new ApiError(401, "Wrong phone/email or password");
  }
  if (!user.isActive) throw new ApiError(403, "This account has been disabled");

  const { passwordHash: _, ...safe } = user;
  return { user: safe, token: signToken({ sub: user.id, role: user.role }) };
}

export async function me(userId: string) {
  const user = await prisma.user.findUnique({ where: { id: userId }, select: publicUserSelect });
  if (!user) throw new ApiError(404, "User not found");
  return user;
}
