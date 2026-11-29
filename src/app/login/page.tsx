import type { Metadata } from "next";

import { LoginForm } from "@/features/auth/login-form";

export const metadata: Metadata = { title: "Đăng nhập" };

export default function LoginPage() {
  return (
    <div className="grid min-h-dvh lg:grid-cols-2">
      <div className="hidden flex-col justify-between bg-primary p-10 text-primary-foreground lg:flex">
        <div className="flex items-center gap-2 text-lg font-semibold">
          <div className="flex size-8 items-center justify-center rounded-md bg-primary-foreground font-bold text-primary">E</div>
          Company ERP Pro
        </div>
        <div className="space-y-2">
          <p className="text-3xl font-semibold leading-tight">Quản trị doanh nghiệp đa công ty, đa chi nhánh, đa cửa hàng.</p>
          <p className="text-primary-foreground/70">Phân quyền theo vai trò và theo tài nguyên, xác thực hai lớp, nhật ký kiểm toán không thể chỉnh sửa.</p>
        </div>
        <p className="text-sm text-primary-foreground/60">© Company ERP Pro</p>
      </div>
      <div className="flex items-center justify-center p-6">
        <div className="w-full max-w-sm">
          <LoginForm />
        </div>
      </div>
    </div>
  );
}
