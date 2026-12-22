import { zodResolver } from "@hookform/resolvers/zod";
import { GraduationCap } from "lucide-react";
import { useForm } from "react-hook-form";
import { Link } from "wouter";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useAuth } from "@/hooks/useAuth";
import { loginSchema, registerSchema } from "@shared/schema";

interface TextFieldProps {
  name: string;
  label: string;
  autoComplete: string;
  type?: string;
}

function TextField({ name, label, ...input }: TextFieldProps) {
  return (
    <FormField
      name={name}
      render={({ field }) => (
        <FormItem>
          <FormLabel>{label}</FormLabel>
          <FormControl>
            <Input {...input} {...field} />
          </FormControl>
          <FormMessage />
        </FormItem>
      )}
    />
  );
}

function SignIn() {
  const { loginMutation } = useAuth();
  const form = useForm({
    resolver: zodResolver(loginSchema),
    defaultValues: { username: "", password: "" },
  });
  return (
    <Form {...form}>
      <form onSubmit={form.handleSubmit((details) => loginMutation.mutate(details))} className="space-y-4">
        <TextField name="username" label="Username" autoComplete="username" />
        <TextField name="password" label="Password" type="password" autoComplete="current-password" />
        <Button type="submit" className="w-full" disabled={loginMutation.isPending}>
          {loginMutation.isPending ? "Signing in…" : "Sign in"}
        </Button>
      </form>
    </Form>
  );
}

function SignUp() {
  const { registerMutation } = useAuth();
  const form = useForm({
    resolver: zodResolver(registerSchema),
    defaultValues: {
      username: "",
      email: "",
      firstName: "",
      lastName: "",
      college: "",
      password: "",
      confirmPassword: "",
    },
  });
  return (
    <Form {...form}>
      <form onSubmit={form.handleSubmit((details) => registerMutation.mutate(details))} className="space-y-4">
        <div className="grid grid-cols-2 items-start gap-4">
          <TextField name="firstName" label="First name" autoComplete="given-name" />
          <TextField name="lastName" label="Last name" autoComplete="family-name" />
        </div>
        <TextField name="username" label="Username" autoComplete="username" />
        <TextField name="email" label="Email" type="email" autoComplete="email" />
        <TextField name="college" label="College (optional)" autoComplete="organization" />
        <TextField name="password" label="Password" type="password" autoComplete="new-password" />
        <TextField
          name="confirmPassword"
          label="Repeat the password"
          type="password"
          autoComplete="new-password"
        />
        <Button type="submit" className="w-full" disabled={registerMutation.isPending}>
          {registerMutation.isPending ? "Creating your account…" : "Create account"}
        </Button>
      </form>
    </Form>
  );
}

export default function AuthPage() {
  return (
    <main className="flex min-h-screen flex-col items-center justify-center bg-gradient-to-br from-green-50 to-blue-50 px-4 py-12">
      <Link href="/" className="mb-6 flex items-center gap-3">
        <span className="flex h-10 w-10 items-center justify-center rounded-lg bg-primary">
          <GraduationCap className="h-6 w-6 text-white" />
        </span>
        <span className="text-2xl font-bold text-gray-900">LearnScope</span>
      </Link>
      <Card className="w-full max-w-md">
        <CardHeader className="text-center">
          <h1 className="text-xl font-semibold">Sign in or create an account</h1>
        </CardHeader>
        <CardContent>
          <Tabs defaultValue="login">
            <TabsList className="mb-4 grid w-full grid-cols-2">
              <TabsTrigger value="login">Sign in</TabsTrigger>
              <TabsTrigger value="register">Sign up</TabsTrigger>
            </TabsList>
            {/* Both stay in the page, so switching tabs keeps what was typed. */}
            <TabsContent value="login" forceMount className="data-[state=inactive]:hidden">
              <SignIn />
            </TabsContent>
            <TabsContent value="register" forceMount className="data-[state=inactive]:hidden">
              <SignUp />
            </TabsContent>
          </Tabs>
        </CardContent>
      </Card>
    </main>
  );
}
