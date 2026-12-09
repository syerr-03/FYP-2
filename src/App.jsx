import { useState } from "react";
import "./App.css";

import { signInWithEmailAndPassword, signOut } from "firebase/auth";
import { auth, db } from "./firebase";
import { doc, getDoc } from "firebase/firestore";

import AdminDashboard from "./AdminDashboard";
import OperatorDashboard from "./OperatorDashboard";
import QCDashboard from "./QCDashboard";

const roleEmails = {
  admin001: "syarifahnaniey@gmail.com",
  operator001: "syashananiey@gmail.com",
  qc001: "s23a0160@siswa.umk.edu.my",
};

function App() {
  const [userId, setUserId] = useState("");
  const [password, setPassword] = useState("");
  const [message, setMessage] = useState("");
  const [role, setRole] = useState("");
  const [selectedRole, setSelectedRole] = useState("admin");
  const [showPassword, setShowPassword] = useState(false);

  const selectLoginRole = (newRole) => {
    setSelectedRole(newRole);
    setUserId(newRole + "001");
    setPassword("");
    setMessage("");
  };

  // LOGIN
  const handleLogin = async () => {
    const enteredUserId = userId.trim();
    const email = roleEmails[enteredUserId];

    if (!email) {
      setMessage("Invalid User ID or Password");
      return;
    }

    try {
      // Verify email and password
      const userCredential = await signInWithEmailAndPassword(
        auth,
        email,
        password
      );

      const uid = userCredential.user.uid;

      // Retrieve user information from Firestore
      const userRef = doc(db, "users", uid);
      const userSnap = await getDoc(userRef);

      if (!userSnap.exists()) {
        await signOut(auth);
        setMessage("User account not found.");
        return;
      }

      const userData = userSnap.data();

      // Verify User ID and email
      if (
        userData.User_ID !== enteredUserId ||
        userData.Email !== userCredential.user.email
      ) {
        await signOut(auth);
        setMessage("Invalid user account.");
        return;
      }

      // Verify account status
      if (userData.Status !== "Active") {
        await signOut(auth);
        setMessage("Your account is inactive.");
        return;
      }

      // Verify user role
      const validRoles = ["admin", "operator", "qc"];

      if (
        !validRoles.includes(userData.Role) ||
        userData.Role !== enteredUserId.replace("001", "")
      ) {
        await signOut(auth);
        setMessage("Invalid user role.");
        return;
      }

      // Navigate to the correct dashboard
      setRole(userData.Role);
      setSelectedRole(userData.Role);
      setMessage("");

    } catch (error) {
      console.error("Login error:", error);

      if (auth.currentUser) {
        await signOut(auth);
      }

      if (error.code === "permission-denied") {
        setMessage("Unable to access user profile.");
      } else {
        setMessage("Invalid User ID or Password");
      }
    }
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    handleLogin();
  };

  // LOGOUT
  const handleLogout = async () => {
    try {
      await signOut(auth);

      setSelectedRole(role);
      setUserId(role + "001");

      setRole("");
      setMessage("");
      setPassword("");
      setShowPassword(false);

    } catch (error) {
      console.error("Logout error:", error);
      setMessage("Logout failed. Please try again.");
    }
  };


  // ADMIN DASHBOARD
  if (role === "admin") {
    return (
      <AdminDashboard onLogout={handleLogout} />
    );
  }

  // OPERATOR DASHBOARD
  if (role === "operator") {
    return <OperatorDashboard onLogout={handleLogout} />;
  }

  // QC DASHBOARD
  if (role === "qc") {
    return (
      <QCDashboard onLogout={handleLogout} />
    );
  }

  // LOGIN PAGE
return (
  <div className="login-page">
    <div className="login-card">

      <div className="login-left">

        <div className="login-decoration"></div>

        <div className="login-identity">

          <div className="login-logo">
            <svg
              width="32"
              height="32"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.7"
              strokeLinejoin="round"
            >
              <path d="M12 2 21 7v10l-9 5-9-5V7l9-5Z" />
              <path d="m3 7 9 5 9-5M12 12v10" />
            </svg>
          </div>

          <h1>KasyTrack <span>360</span></h1>

          <div className="login-brand-line"></div>

        </div>
      </div>

      <div className="login-right">

        <h2>System Access</h2>

        <div className="login-role-tabs">
          {[
            { id: "admin", label: "Admin" },
            { id: "operator", label: "Operator" },
            { id: "qc", label: "QC" }
          ].map((item) => (
            <button
              key={item.id}
              type="button"
              className={
                selectedRole === item.id
                  ? "login-role-tab active"
                  : "login-role-tab"
              }
              onClick={() => selectLoginRole(item.id)}
            >
              {item.label}
            </button>
          ))}
        </div>

        <form onSubmit={handleSubmit}>

          <label htmlFor="username">User ID</label>

          <input
            id="username"
            type="text"
            name="username"
            autoComplete="username"
            placeholder="Enter your User ID"
            value={userId}
            onChange={(e) => {
              const value = e.target.value;
              setUserId(value);

              if (roleEmails[value.trim()]) {
                setSelectedRole(
                  value.trim().replace("001", "")
                );
              }
            }}
          />

          <label htmlFor="password">Password</label>

          <div className="login-password-wrapper">

            <input
              id="password"
              type={showPassword ? "text" : "password"}
              name="password"
              autoComplete="current-password"
              placeholder="Enter your password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />

            <button
              type="button"
              className="login-password-toggle"
              onClick={() => setShowPassword(!showPassword)}
              aria-label={
                showPassword ? "Hide password" : "Show password"
              }
            >
              <svg
                width="17"
                height="17"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.6"
              >
                <path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12Z" />
                <circle cx="12" cy="12" r="3" />
                {showPassword && (
                  <path d="m3 3 18 18" />
                )}
              </svg>
            </button>

          </div>

          <button type="submit" className="login-submit">
            Login <span>→</span>
          </button>

        </form>

        {message && (
          <p className="login-message">{message}</p>
        )}

        <p className="footer">
          Authorized Personnel Only
        </p>

      </div>
    </div>
  </div>
);
}

export default App;
