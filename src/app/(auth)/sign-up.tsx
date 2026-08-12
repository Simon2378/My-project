// The sign-up form. Handles both roles (Student / Lecturer toggle) in one
// screen, showing different extra fields depending which is selected:
// students pick a Level (no Student ID field — that's auto-generated, see
// below), lecturers enter a Staff ID.
//
// Sign-up creates a Supabase auth user and profile row. Students also
// get an auto-generated Student ID before the account is created.
// The underlying Supabase auth flow sends a real confirmation email to
// the user's address if email confirmation is enabled in the project.

import { Link, router } from "expo-router";
import { useEffect, useState } from "react";
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
} from "react-native";

import { FormField } from "@/components/form-field";
import { PrimaryButton } from "@/components/primary-button";
import { SelectField } from "@/components/select-field";
import { ThemedText } from "@/components/themed-text";
import { ThemedView } from "@/components/themed-view";
import { MaxContentWidth, Radius, Shadows, Spacing } from "@/constants/theme";
import { useAuth } from "@/context/auth-context";
import { listDepartments } from "@/data/departments-repository";
import { generateStudentId } from "@/data/users-repository";
import { useTheme } from "@/hooks/use-theme";
import { Department, LEVELS, Level, Role } from "@/types/models";

export default function SignUpScreen() {
  const { signUp } = useAuth();
  const theme = useTheme();

  const [departments, setDepartments] = useState<Department[]>([]);
  const [role, setRole] = useState<Role>("student");
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [departmentId, setDepartmentId] = useState<string | null>(null);
  const [level, setLevel] = useState<Level | null>(null);
  const [staffId, setStaffId] = useState("");
  const [address, setAddress] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  // Which part of the screen is showing: the form, the generated
  // student ID step for students, or the final email-sent confirmation.
  const [step, setStep] = useState<"form" | "student-id" | "email-sent">(
    "form",
  );
  // Set once, right before the 'student-id' step is shown — this exact
  // value is what gets saved as the account's studentId, so what the
  // student sees here is guaranteed to match what ends up on their ID/QR.
  const [generatedStudentId, setGeneratedStudentId] = useState("");

  // Load the department list once, to fill the Department dropdown below.
  useEffect(() => {
    let isMounted = true;
    async function loadDepartments() {
      try {
        const deps = await listDepartments();
        if (isMounted) {
          setDepartments(deps);
          setError(null);
        }
      } catch (err) {
        // Don't let a failed lookup throw an uncaught error which shows
        // the red developer overlay on the device — surface a friendly
        // message instead and continue so the user can still interact.
        console.warn("Failed to load departments:", err);
        if (isMounted) setError("Unable to load departments. Try again later.");
      }
    }

    loadDepartments();
    return () => {
      isMounted = false;
    };
  }, []);

  // Runs when "Continue" is tapped on the form. Validates the fields
  // and either shows the generated Student ID for students or creates the
  // lecturer account immediately.
  async function handleContinue() {
    setError(null);

    if (!fullName.trim() || !email.trim() || !password) {
      setError("Please fill in your name, email, and password.");
      return;
    }
    if (password !== confirmPassword) {
      setError("Passwords do not match.");
      return;
    }
    if (!departmentId) {
      setError("Please select your department.");
      return;
    }
    if (role === "student" && !level) {
      setError("Please select your level.");
      return;
    }
    if (role === "lecturer" && !staffId.trim()) {
      setError("Please enter your staff ID.");
      return;
    }

    if (role === "student") {
      setLoading(true);
      try {
        const department = departments.find((dept) => dept.id === departmentId);
        const newStudentId = await generateStudentId(department?.code ?? "GEN");
        setGeneratedStudentId(newStudentId);
        setStep("student-id");
      } catch (err) {
        setError(err instanceof Error ? err.message : "Something went wrong.");
      } finally {
        setLoading(false);
      }
      return;
    }

    await createAccount();
  }

  async function createAccount() {
    setLoading(true);
    try {
      await signUp({
        role,
        fullName,
        email,
        password,
        departmentId: departmentId!,
        address,
        level: level ?? undefined,
        studentId: role === "student" ? generatedStudentId : undefined,
        staffId: role === "lecturer" ? staffId.trim() : undefined,
      });
      setStep("email-sent");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong.");
      setStep("form");
    } finally {
      setLoading(false);
    }
  }

  return (
    <KeyboardAvoidingView
      style={styles.flex}
      behavior={Platform.select({ ios: "padding", default: undefined })}
    >
      <ScrollView contentContainerStyle={styles.scrollContent}>
        <ThemedView type={Platform.OS === "web" ? "backgroundElement" : undefined} style={styles.card}>
          <ThemedText type="smallBold" themeColor="tint" style={styles.brand}>
            BernyTrack
          </ThemedText>

          {step === "form" && (
            <>
              <ThemedText type="title" style={styles.title}>
                Create account
              </ThemedText>
              <ThemedText themeColor="textSecondary">
                Register once — your attendance QR ID is generated
                automatically.
              </ThemedText>

              {/* Student/Lecturer toggle — changes which extra fields show further down */}
              <View style={styles.roleToggle}>
                {(["student", "lecturer"] as Role[]).map((option) => (
                  <Pressable
                    key={option}
                    onPress={() => setRole(option)}
                    style={[
                      styles.roleOption,
                      {
                        backgroundColor:
                          role === option
                            ? theme.tint
                            : theme.backgroundElement,
                        borderColor: theme.border,
                      },
                    ]}
                  >
                    <ThemedText
                      type="smallBold"
                      style={{
                        color: role === option ? theme.onTint : theme.text,
                      }}
                    >
                      {option === "student" ? "Student" : "Lecturer"}
                    </ThemedText>
                  </Pressable>
                ))}
              </View>

              <ThemedView style={styles.form}>
                <FormField
                  label="Full name"
                  value={fullName}
                  onChangeText={setFullName}
                  placeholder="Jane Doe"
                />
                <FormField
                  label="Email"
                  value={email}
                  onChangeText={setEmail}
                  autoCapitalize="none"
                  keyboardType="email-address"
                  placeholder="you@gmail.com"
                />
                <FormField
                  label="Password"
                  value={password}
                  onChangeText={setPassword}
                  secureTextEntry
                />
                <FormField
                  label="Confirm password"
                  value={confirmPassword}
                  onChangeText={setConfirmPassword}
                  secureTextEntry
                />

                <SelectField
                  label="Department"
                  value={departmentId}
                  onChange={setDepartmentId}
                  options={departments.map((department) => ({
                    label: department.name,
                    value: department.id,
                  }))}
                />

                {role === "student" && (
                  <SelectField
                    label="Level"
                    value={level}
                    onChange={setLevel}
                    options={LEVELS.map((lvl) => ({
                      label: `${lvl} Level`,
                      value: lvl,
                    }))}
                  />
                )}

                {role === "lecturer" && (
                  <FormField
                    label="Staff ID"
                    value={staffId}
                    onChangeText={setStaffId}
                    autoCapitalize="characters"
                    placeholder="e.g. STF-0042"
                  />
                )}

                <FormField
                  label="Address"
                  value={address}
                  onChangeText={setAddress}
                  placeholder="Campus hostel / home address"
                />

                {error ? (
                  <ThemedText themeColor="danger" type="small">
                    {error}
                  </ThemedText>
                ) : null}

                <PrimaryButton
                  label="Continue"
                  loading={loading}
                  onPress={handleContinue}
                />
              </ThemedView>

              <ThemedView style={styles.footer}>
                <ThemedText type="small" themeColor="textSecondary">
                  Already have an account?
                </ThemedText>
                <Link href="/sign-in">
                  <ThemedText type="linkPrimary" style={styles.footerLink}>
                    Sign in
                  </ThemedText>
                </Link>
              </ThemedView>
            </>
          )}

          {step === "email-sent" && (
            <>
              <ThemedText type="title" style={styles.title}>
                Check your email
              </ThemedText>
              <ThemedText themeColor="textSecondary">
                A confirmation message has been sent to {email}. Confirm it
                before signing in.
              </ThemedText>

              {role === "student" ? (
                <ThemedView type="backgroundElement" style={styles.codeCard}>
                  <ThemedText type="small" themeColor="textSecondary">
                    Your Student ID is shown here so you can save it before
                    signing in.
                  </ThemedText>
                  <ThemedText type="title" style={styles.codeDisplay}>
                    {generatedStudentId}
                  </ThemedText>
                </ThemedView>
              ) : null}

              <ThemedView style={styles.form}>
                <PrimaryButton
                  label="Back to Sign In"
                  variant="secondary"
                  onPress={() => router.replace("/sign-in")}
                />
              </ThemedView>
            </>
          )}

          {step === "student-id" && (
            <>
              <ThemedText type="title" style={styles.title}>
                Your student ID
              </ThemedText>
              <ThemedText themeColor="textSecondary">
                This is the ID that will appear on your student QR card. Tap
                Continue to finish creating your account.
              </ThemedText>

              <ThemedView type="backgroundElement" style={styles.codeCard}>
                <ThemedText type="small" themeColor="textSecondary">
                  Student ID
                </ThemedText>
                <ThemedText type="title" style={styles.codeDisplay}>
                  {generatedStudentId}
                </ThemedText>
              </ThemedView>

              <ThemedView style={styles.form}>
                {error ? (
                  <ThemedText themeColor="danger" type="small">
                    {error}
                  </ThemedText>
                ) : null}
                <PrimaryButton
                  label="Continue"
                  loading={loading}
                  onPress={createAccount}
                />
                <PrimaryButton
                  label="Back"
                  variant="secondary"
                  onPress={() => setStep("form")}
                />
              </ThemedView>
            </>
          )}
        </ThemedView>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  flex: {
    flex: 1,
  },
  scrollContent: {
    flexGrow: 1,
    alignItems: "center",
    padding: Spacing.four,
  },
  card: {
    width: "100%",
    maxWidth: MaxContentWidth / 2,
    gap: Spacing.three,
    // Boxed/elevated only where there's room to float in (web) — full-bleed
    // on a phone so the form still reads as filling the whole screen.
    ...(Platform.OS === "web"
      ? { padding: Spacing.five, borderRadius: Radius.lg, ...Shadows.card }
      : null),
  },
  brand: {
    fontSize: 18,
    textTransform: "uppercase",
    letterSpacing: 1,
  },
  title: {
    fontSize: 32,
    lineHeight: 38,
  },
  roleToggle: {
    flexDirection: "row",
    gap: Spacing.two,
  },
  roleOption: {
    flex: 1,
    borderWidth: 1,
    borderRadius: Spacing.two,
    paddingVertical: Spacing.two,
    alignItems: "center",
  },
  form: {
    gap: Spacing.three,
  },
  footer: {
    flexDirection: "row",
    justifyContent: "center",
    alignItems: "center",
    gap: Spacing.one,
    marginTop: Spacing.two,
  },
  // linkPrimary has a taller lineHeight than the "small" text next to it —
  // match it here so "Sign in" sits on the same line instead of looking pushed down.
  footerLink: {
    lineHeight: 20,
  },
  codeCard: {
    borderRadius: Spacing.three,
    padding: Spacing.four,
    alignItems: "center",
    gap: Spacing.two,
  },
  codeDisplay: {
    fontSize: 36,
    letterSpacing: 6,
  },
});
