import Image from "next/image"
import { LoginForm } from '@/components/login-form';

export default function LoginPage() {
  return (
    <div className="font-geist grid min-h-svh lg:grid-cols-2">
      <div className="flex flex-col gap-4 p-6 md:p-10">
        <div className="flex flex-1 items-center justify-center">
          <div className="w-full max-w-xs">
            <LoginForm />
          </div>
        </div>
      </div>
      <div className="bg-muted relative hidden lg:block">
        <Image
          src="/IMG_4971.JPG"
          alt="Peserta pelatihan menempelkan catatan kontrak belajar di papan"
          fill
          sizes="50vw"
          // The people stand right of centre; keep them in frame when the tall
          // panel crops the sides.
          className="object-cover object-[65%_50%]"
          priority
        />
      </div>
    </div>
  )
}
