"use client";

import { createFirstOwnerAction, signIn } from "@/server/actions/admins";
import { MIN_PASSWORD_LENGTH } from "@/lib/password-policy";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useState } from "react";

export function NewAdminForm() {
  const router = useRouter();

  const [formData, setFormData] = useState({
    email: "",
    firstName: "",
    lastName: "",
    middleInitial: "",
    password: "",
    confirmPassword: "",
  });

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState(false);

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const { name, value } = e.target;
    setFormData((prev) => ({
      ...prev,
      [name]: value,
    }));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setLoading(true);

    if (!formData.firstName) return setError("First name is required!");
    if (!formData.lastName) return setError("Last name is required!");
    if (!formData.email) return setError("Email is required!");
    if (!formData.password) return setError("Password is required!");
    if (!formData.confirmPassword) return setError("Confirm password is required!");
    if (formData.password.length < MIN_PASSWORD_LENGTH)
      return setError(`Password must be at least ${MIN_PASSWORD_LENGTH} characters long!`);
    if (formData.password !== formData.confirmPassword) return setError("Passwords do not match!");

    try {
      const result = await createFirstOwnerAction({
        email: formData.email,
        password: formData.password,
        firstName: formData.firstName,
        middleInitial: formData.middleInitial,
        lastName: formData.lastName,
      });

      if (result.ok) {
        setSuccess(true);
        setFormData({
          email: "",
          firstName: "",
          middleInitial: "",
          lastName: "",
          password: "",
          confirmPassword: "",
        });
        router.push("/login");
      } else {
        setError(result.message);
      }
    } catch (error) {
      return error;
    } finally {
      setLoading(false);
    }
  };

  const pathname = usePathname();

  const adminPage: Record<string, string> = {
    "/getting-started": "",
    "/new-admin": "Add New Admin",
  };

  const formTitle = adminPage[pathname] || "";

  return (
    <form
      onSubmit={handleSubmit}
      className="mx-auto flex w-full max-w-2xl flex-col gap-[1.5rem] rounded-[1.5rem] border border-slate-200 bg-white px-[2rem] py-[1.5rem]"
    >
      <h2 className="pb-[0.5rem] text-center text-[1.185rem] font-semibold md:text-[1.5rem]">
        {formTitle}
      </h2>
      <div className="flex flex-col gap-[1rem]">
        <div className="flex flex-col gap-[0.5rem]">
          <label htmlFor="name">Full Name</label>
          <div className="flex flex-row gap-[0.5rem]">
            <input
              id="firstName"
              name="firstName"
              type="text"
              autoComplete="firstName"
              required
              className="w-1/2 rounded-md border-[0.5px] border-slate-300 px-[1.5rem] py-[0.5rem]"
              placeholder="First (*)"
              value={formData.firstName}
              onChange={handleInputChange}
            />
            <input
              id="middleInitial"
              name="middleInitial"
              type="text"
              autoComplete="middleInitial"
              required
              className="w-1/4 rounded-md border-[0.5px] border-slate-300 px-[1.5rem] py-[0.5rem]"
              placeholder="M. Initial"
              value={formData.middleInitial}
              onChange={handleInputChange}
            />
            <input
              id="lastName"
              name="lastName"
              type="text"
              autoComplete="lastName"
              required
              className="w-1/2 rounded-md border-[0.5px] border-slate-300 px-[1.5rem] py-[0.5rem]"
              placeholder="Last Name (*)"
              value={formData.lastName}
              onChange={handleInputChange}
            />
          </div>
        </div>
        <div className="flex flex-col gap-[0.5rem]">
          <label htmlFor="email">Email Address (*)</label>
          <input
            id="email"
            name="email"
            type="email"
            autoComplete="email"
            required
            className="rounded-md border-[0.5px] border-slate-300 px-[1.5rem] py-[0.5rem]"
            placeholder="enter your email address"
            value={formData.email}
            onChange={handleInputChange}
          />
        </div>
        <div className="flex flex-col gap-[0.5rem]">
          <div className="flex flex-row gap-[0.5rem]">
            <div className="flex w-1/2 flex-col gap-[0.5rem]">
              <label htmlFor="name">Password</label>
              <input
                id="password"
                name="password"
                type="password"
                autoComplete="password"
                required
                className="rounded-md border-[0.5px] border-slate-300 px-[1.5rem] py-[0.5rem]"
                placeholder="enter your password"
                value={formData.password}
                onChange={handleInputChange}
              />
            </div>
            <div className="flex w-1/2 flex-col gap-[0.5rem]">
              <label htmlFor="name">Confirm Password</label>
              <input
                id="confirmPassword"
                name="confirmPassword"
                type="password"
                autoComplete="confirmPassword"
                required
                className="rounded-md border-[0.5px] border-slate-300 px-[1.5rem] py-[0.5rem]"
                placeholder="enter your password"
                value={formData.confirmPassword}
                onChange={handleInputChange}
              />
            </div>
          </div>
        </div>
        {error && <p className="text-red-500">{error}</p>}
        {success && <p className="text-green-500">Admin created successfully!</p>}

        <button
          type="submit"
          disabled={loading}
          className="group bg-accent hover:bg-accent/75 relative mt-[1rem] flex w-full cursor-pointer justify-center rounded-full px-[1.5rem] py-[0.5rem] font-semibold text-slate-50 transition-all focus:ring-2 focus:ring-slate-950 focus:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50"
        >
          Create Admin
        </button>
      </div>
    </form>
  );
}

export function LoginForm() {
  const router = useRouter();
  const [formData, setFormData] = useState({
    email: "",
    password: "",
  });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const { name, value } = e.target;
    setFormData((prev) => ({
      ...prev,
      [name]: value,
    }));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!formData.email) {
      setError("Email is required!");
      setLoading(false);
      return;
    }

    if (!formData.password) {
      setError("Password is required!");
      setLoading(false);
      return;
    }

    try {
      const result = await signIn({ email: formData.email, password: formData.password });

      if (result.ok) {
        router.push("/");
        router.refresh();
      } else {
        setError(result.message);
      }
    } catch (error) {
      return error;
    } finally {
      setLoading(false);
    }
  };

  return (
    <form
      onSubmit={handleSubmit}
      className="mx-auto flex w-full max-w-2xl flex-col gap-[1.5rem] rounded-[1.5rem] border border-slate-200 bg-white px-[2rem] py-[1.5rem]"
    >
      <h2 className="pb-[0.5rem] text-center text-[1.185rem] font-semibold md:text-[1.5rem]">
        Login Form
      </h2>

      <div className="flex flex-col gap-[1rem]">
        <div className="flex flex-col gap-[0.5rem]">
          <label htmlFor="email">Email Address</label>
          <input
            id="email"
            name="email"
            type="email"
            autoComplete="email"
            required
            className="rounded-md border-[0.5px] border-slate-300 px-[1.5rem] py-[0.5rem]"
            placeholder="enter your email address"
            value={formData.email}
            onChange={handleInputChange}
          />
        </div>
        <div className="flex flex-col gap-[0.5rem]">
          <label htmlFor="password">Password</label>
          <input
            id="password"
            name="password"
            type="password"
            autoComplete="password"
            required
            className="rounded-md border-[0.5px] border-slate-300 px-[1.5rem] py-[0.5rem]"
            placeholder="enter your password"
            value={formData.password}
            onChange={handleInputChange}
          />
        </div>

        {error && <h3 className="text-sm text-red-800">{error}</h3>}
        <button
          type="submit"
          disabled={loading}
          className="group bg-accent hover:bg-accent/75 relative mt-[1rem] flex w-full cursor-pointer justify-center rounded-full px-[1.5rem] py-[0.5rem] font-semibold text-slate-50 transition-all focus:ring-2 focus:ring-slate-950 focus:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50"
        >
          Login
        </button>
        <Link href="reset-password" className="font-medium text-slate-500 hover:underline">
          Forgot your password?
        </Link>
      </div>
    </form>
  );
}
