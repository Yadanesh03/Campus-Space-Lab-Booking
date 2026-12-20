import { useState, type ChangeEvent, type FormEvent } from 'react';
import { Link } from 'react-router';
import { Button } from '../../components/ui/Button';
import { FormAlert } from '../../components/ui/FormAlert';
import { TextField } from '../../components/ui/TextField';
import { hasErrors, splitServerErrors, type FieldErrors } from '../../lib/formErrors';
import { AuthCard } from './AuthCard';
import { useLogin } from './hooks';
import { LOGIN_FIELDS, validateLogin, type LoginValues } from './validation';

export function LoginPage() {
  const login = useLogin();
  const [values, setValues] = useState<LoginValues>({ email: '', password: '' });
  const [errors, setErrors] = useState<FieldErrors<keyof LoginValues>>({});
  const [formError, setFormError] = useState<string | null>(null);

  const onChange = (event: ChangeEvent<HTMLInputElement>) => {
    const field = event.target.name as keyof LoginValues;
    setValues((prev) => ({ ...prev, [field]: event.target.value }));
    setErrors((prev) => ({ ...prev, [field]: undefined }));
  };

  const onSubmit = (event: FormEvent) => {
    event.preventDefault();
    setFormError(null);
    const clientErrors = validateLogin(values);
    setErrors(clientErrors);
    if (hasErrors(clientErrors)) return;

    // On success the session is cached and GuestOnly redirects to where the user came from.
    login.mutate(values, {
      onError: (error) => {
        const server = splitServerErrors(error, LOGIN_FIELDS);
        setErrors(server.fieldErrors);
        setFormError(server.formError);
      },
    });
  };

  return (
    <AuthCard
      title="Sign in"
      footer={
        <>
          New here?{' '}
          <Link to="/register" className="font-medium text-indigo-700 underline">
            Create an account
          </Link>
        </>
      }
    >
      <form noValidate onSubmit={onSubmit} className="space-y-4">
        <FormAlert message={formError} />
        <TextField
          label="Email"
          name="email"
          type="email"
          autoComplete="email"
          value={values.email}
          onChange={onChange}
          error={errors.email}
        />
        <TextField
          label="Password"
          name="password"
          type="password"
          autoComplete="current-password"
          value={values.password}
          onChange={onChange}
          error={errors.password}
        />
        <Button
          type="submit"
          className="w-full"
          loading={login.isPending}
          loadingText="Signing in…"
        >
          Sign in
        </Button>
      </form>
    </AuthCard>
  );
}
