import React, { useState, useEffect, useCallback, useMemo } from 'react';
// Note: All Firebase module imports were removed here.
// The functions are accessed via the global 'window.firebase' object.

import { Calendar, Droplets, Utensils, Zap, Sunrise, Sun, Sunset, Coffee, LogOut, UserPlus, LogIn, PlusCircle, Trash2, Edit, CheckCircle, DollarSign } from 'lucide-react';

// --- Global Variable Setup (Mandatory for Canvas Environment) ---
const appId = typeof __app_id !== 'undefined' ? __app_id : 'default-diet-app';

// >>>>>> START OF REQUIRED MANUAL CHANGE (Your Firebase configuration) <<<<<<
const CUSTOM_FIREBASE_CONFIG = {
  apiKey: "AIzaSyCtE7vrGm8kkuxkUXsQWk8hqI7_z9y6vYw", 
  authDomain: "diet-app-2004.firebaseapp.com", 
  projectId: "diet-app-2004",
  storageBucket: "diet-app-2004.firebasestorage.app",
  messagingSenderId: "896391216570",
  appId: "1:896391216570:web:4a517cea69a21d69a8f183", 
  measurementId: "G-XXXXXXXXXX" 
};
// >>>>>> END OF REQUIRED MANUAL CHANGE <<<<<<

// Uses the Canvas config if available, otherwise falls back to your custom config
const firebaseConfig = typeof __firebase_config !== 'undefined' ? JSON.parse(__firebase_config) : CUSTOM_FIREBASE_CONFIG;
const initialAuthToken = typeof __initial_auth_token !== 'undefined' ? __initial_auth_token : null;


// Helper to convert date to YYYY-MM-DD string
const formatDate = (date) => new Date(date).toISOString().split('T')[0];

const SUBSCRIPTION_PLANS = [
    { id: 'monthly', duration: 30, price: 29, label: 'Monthly Plan', description: '₹29 per month.', period: 'month' },
    { id: 'semiannual', duration: 180, price: 59, label: '6-Month Plan', description: '₹59 for six months.', period: '6 months' },
    { id: 'annual', duration: 365, price: 99, label: 'Annual Plan', description: '₹99 for the full year.', period: 'year' },
];

// --- Internal Indian Dish Database (Simplified for demonstration) ---
const INDIAN_FOOD_DB = [
    { name: 'Chicken Curry (1 bowl)', serving: 200, unit: 'g', kcal: 300, protein: 25 },
    { name: 'Paneer Bhurji (1 bowl)', serving: 150, unit: 'g', kcal: 350, protein: 20 },
    { name: 'Boiled Eggs', serving: 1, unit: 'item', kcal: 75, protein: 6 },
    { name: 'Dal Tadka (1 bowl)', serving: 150, unit: 'g', kcal: 180, protein: 9 },
    { name: 'Whole Wheat Roti', serving: 1, unit: 'item', kcal: 120, protein: 4 },
    { name: 'Cooked Rice (1 bowl)', serving: 150, unit: 'g', kcal: 200, protein: 4 },
    { name: 'Aloo Paratha', serving: 1, unit: 'item', kcal: 250, protein: 6 },
    { name: 'Besan Cheela', serving: 1, unit: 'item', kcal: 150, protein: 8 },
    { name: 'Curd/Dahi (1 bowl)', serving: 150, unit: 'g', kcal: 90, protein: 8 },
    { name: 'Banana', serving: 1, unit: 'item', kcal: 105, protein: 1.3 },
    { name: 'Almonds', serving: 10, unit: 'g', kcal: 60, protein: 2.1 },
];

const MEAL_TIMES = [
    { key: 'breakfast', label: 'Breakfast', icon: Sunrise, color: 'text-yellow-icon' },
    { key: 'lunch', label: 'Lunch', icon: Sun, color: 'text-amber-icon' },
    { key: 'dinner', label: 'Dinner', icon: Sunset, color: 'text-indigo-icon' },
    { key: 'snack', label: 'Snack', icon: Coffee, color: 'text-stone-icon' },
];

// --- Core Calculation Functions (Unchanged) ---
const calculateBMR = (gender, weight, height, age) => {
    if (!weight || !height || !age) return 0;
    let bmr = (10 * weight) + (6.25 * height) - (5 * age);
    return gender === 'male' ? bmr + 5 : bmr - 161;
};

const calculateTDEE = (bmr, activityLevel) => {
    const multipliers = {
        sedentary: 1.2,
        light: 1.375,
        moderate: 1.55,
        very: 1.725,
        extreme: 1.9,
    };
    return bmr * (multipliers[activityLevel] || 1.2);
};

const calculateTargets = (tdee, goal, weight) => {
    let targetKcal = tdee;
    if (goal === 'bulking') {
        targetKcal += 400; // Calorie Surplus
    } else if (goal === 'fatloss') {
        targetKcal -= 500; // Calorie Deficit
    }
    const proteinMultiplier = goal === 'bulking' ? 2.2 : 1.8;
    const targetProtein = weight * proteinMultiplier;

    return { targetKcal: Math.round(targetKcal), targetProtein: Math.round(targetProtein) };
};

const calculateBMI = (weight, height) => {
    if (!weight || !height) return 0;
    const heightInMeters = height / 100;
    return (weight / (heightInMeters * heightInMeters)).toFixed(2);
};

// Helper function to check trial status
const getTrialStatus = (profile) => {
    if (!profile) {
        return { status: 'loading', remainingDays: 0 };
    }
    
    if (profile.subscriptionStatus === 'active') {
        return { status: 'active', remainingDays: 0 };
    }
    
    if (profile.subscriptionStatus === 'trial' && profile.subscriptionStartDate) {
        const start = new Date(profile.subscriptionStartDate);
        const today = new Date();
        const elapsed = today - start;
        const remainingDays = Math.ceil(30 - (elapsed / (1000 * 60 * 60 * 24)));
        
        if (remainingDays > 0) {
            return { status: 'trial', remainingDays };
        } else {
            return { status: 'expired', remainingDays: 0 };
        }
    }
    
    return { status: profile.subscriptionStatus || 'expired', remainingDays: 0 };
};

// --- Subscription Plan Component (NEW) ---
const SubscriptionScreen = ({ db, userId, setProfile, profile }) => {
    const [selectedPlan, setSelectedPlan] = useState(SUBSCRIPTION_PLANS[0]);
    const [isProcessing, setIsProcessing] = useState(false);
    const [statusMessage, setStatusMessage] = useState('');

    const handleSubscribe = async () => {
        if (!db || !userId) return;
        setIsProcessing(true);
        setStatusMessage('');

        const profilePath = `/artifacts/${appId}/users/${userId}/profile/user_data`;
        const profileRef = db.doc(profilePath); 
        
        // --- SIMULATED PAYMENT SUCCESS (Indian Rupee Pricing) ---
        const endDate = new Date();
        endDate.setDate(endDate.getDate() + selectedPlan.duration);

        try {
            const subscriptionUpdate = {
                subscriptionStatus: 'active',
                planId: selectedPlan.id,
                subscriptionStartDate: formatDate(new Date()),
                subscriptionEndDate: formatDate(endDate),
                planPrice: selectedPlan.price, 
            };

            await profileRef.set(subscriptionUpdate, { merge: true });
            setProfile({ ...profile, ...subscriptionUpdate });
            setStatusMessage(`Subscription to ${selectedPlan.label} successful! Access unlocked.`);
        } catch (e) {
            console.error("Subscription update failed:", e);
            setStatusMessage("Payment simulation failed. Please try again.");
        } finally {
            setIsProcessing(false);
        }
    };

    return (
        <div className="app-container flex-center">
            <div className="auth-card-box" style={{ maxWidth: '600px', padding: '2rem' }}>
                <h2 className="card-title text-indigo-700" style={{ marginBottom: '0.5rem' }}>
                    Unlock Premium Access
                </h2>
                <p className="text-gray-600 text-center" style={{ marginBottom: '2rem' }}>
                    Your free trial has ended. Choose a plan and complete the simulated payment to continue meal logging.
                </p>

                <div className="subscription-plan-grid">
                    {SUBSCRIPTION_PLANS.map(plan => (
                        <div 
                            key={plan.id} 
                            className={`subscription-card ${selectedPlan.id === plan.id ? 'active-plan' : ''}`}
                            onClick={() => setSelectedPlan(plan)}
                        >
                            <h3 className="title-md" style={{ marginBottom: '0.5rem' }}>{plan.label}</h3>
                            <p className="price-tag">₹{plan.price}<span className="price-period">/{plan.period}</span></p>
                            <p className="text-sm text-gray-500">{plan.description}</p>
                            {selectedPlan.id === plan.id && <CheckCircle className="check-icon" style={{ color: '#10b981' }} />}
                        </div>
                    ))}
                </div>

                {statusMessage && (
                    <div className="status-message" style={{ backgroundColor: statusMessage.includes("successful") ? '#d1fae5' : '#fee2e2', color: statusMessage.includes("successful") ? '#065f46' : '#b91c1c' }}>
                        {statusMessage}
                    </div>
                )}
                
                <button
                    onClick={handleSubscribe}
                    className="btn btn-primary btn-full-width"
                    disabled={isProcessing}
                    style={{ marginTop: '2rem' }}
                >
                    <DollarSign style={{ width: '1rem', height: '1rem', marginRight: '0.5rem' }}/>
                    {isProcessing ? 'Processing...' : `Simulate Payment for ₹${selectedPlan.price}`}
                </button>
            </div>
        </div>
    );
};


// --- Auth Screen Component (Unchanged) ---
const AuthScreen = ({ auth, setIsAuthReady }) => {
    const [email, setEmail] = useState('');
    const [password, setPassword] = useState('');
    const [isRegisterMode, setIsRegisterMode] = useState(false);
    const [authError, setAuthError] = useState('');
    const [isSubmitting, setIsSubmitting] = useState(false);

    const handleSubmit = async (e) => {
        e.preventDefault();
        setAuthError('');
        setIsSubmitting(true);

        if (typeof window.firebase === 'undefined' || !window.firebase.auth) {
            setAuthError('Firebase SDK is not loaded. Check index.html and network.');
            setIsSubmitting(false);
            return;
        }

        try {
            if (isRegisterMode) {
                await window.firebase.auth().createUserWithEmailAndPassword(email, password);
            } else {
                await window.firebase.auth().signInWithEmailAndPassword(email, password);
            }
        } catch (error) {
            console.error("Auth Error:", error);
            setAuthError(error.message.replace('Firebase:', '').trim() || 'Authentication failed.');
        } finally {
            setIsSubmitting(false);
        }
    };

    return (
        <div className="app-container flex-center">
            <div className="auth-card-box">
                <h2 className="card-title text-indigo-700" style={{ marginBottom: '1.5rem', textAlign: 'center' }}>
                    {isRegisterMode ? 'Create Account' : 'Sign In'}
                </h2>
                {authError && (
                    <div className="error-message-box" role="alert">
                        {authError}
                    </div>
                )}
                <form onSubmit={handleSubmit} className="form-stack">
                    <div className="form-group">
                        <label className="form-label">Email Address</label>
                        <input
                            type="email"
                            value={email}
                            onChange={(e) => setEmail(e.target.value)}
                            className="form-input"
                            required
                        />
                    </div>
                    <div className="form-group">
                        <label className="form-label">Password</label>
                        <input
                            type="password"
                            value={password}
                            onChange={(e) => setPassword(e.target.value)}
                            className="form-input"
                            required
                        />
                    </div>
                    <button
                        type="submit"
                        className="btn btn-primary btn-full-width"
                        disabled={isSubmitting}
                    >
                        {isSubmitting ? (
                             <div className="animate-spin spinner-white icon-margin"></div>
                        ) : isRegisterMode ? (
                            <><UserPlus className="icon-size-5 icon-margin" /> Register</>
                        ) : (
                            <><LogIn className="icon-size-5 icon-margin" /> Sign In</>
                        )}
                    </button>
                </form>
                <div className="text-center">
                    <button
                        onClick={() => {
                            setIsRegisterMode(prev => !prev);
                            setAuthError('');
                        }}
                        type="button"
                        className="btn-text-link"
                    >
                        {isRegisterMode ? 'Already have an account? Sign In' : "Don't have an account? Register Now"}
                    </button>
                </div>
            </div>
        </div>
    );
};


// --- Main React Component ---

const App = () => {
    const [db, setDb] = useState(null);
    const [auth, setAuth] = useState(null);
    const [userId, setUserId] = useState(null);
    const [isAuthReady, setIsAuthReady] = useState(false);
    const [profile, setProfile] = useState(null);
    const [logs, setLogs] = useState(new Map()); 
    const [isLoading, setIsLoading] = useState(true);
    const [error, setError] = useState('');
    const [currentView, setCurrentView] = useState('dashboard'); 
    const [selectedDate, setSelectedDate] = useState(formatDate(new Date()));
    
    // Form States
    const [mealForm, setMealForm] = useState({
        mealType: MEAL_TIMES[0].key,
        selectedDish: INDIAN_FOOD_DB[0].name,
        quantity: 1
    });

    const [profileForm, setProfileForm] = useState({
        goal: 'fatloss',
        age: 30,
        height: 175,
        weight: 75,
        gender: 'male',
        activity: 'moderate',
    });

    // 1. Firebase Initialization and Authentication
    useEffect(() => {
        if (typeof window.firebase === 'undefined') {
            setError("Firebase SDK not found. Check network connection or index.html.");
            setIsLoading(false);
            return;
        }

        let authInstance;
        try {
            const app = window.firebase.initializeApp(firebaseConfig); 
            const firestore = app.firestore(); 
            authInstance = app.auth();         

            setDb(firestore);
            setAuth(authInstance);

            const unsubscribe = authInstance.onAuthStateChanged(async (user) => {
                if (user) {
                    setUserId(user.uid);
                    if (user.isAnonymous) {
                         console.log("Signed in anonymously or via initial token.");
                    }
                } else {
                    setUserId(null); 
                    setProfile(null); 
                }
                setIsAuthReady(true);
                setIsLoading(false);
            });

            const authenticate = async () => {
                try {
                    if (initialAuthToken && authInstance) {
                        await authInstance.signInWithCustomToken(initialAuthToken);
                    } else if (authInstance) {
                        await authInstance.signInAnonymously(); 
                    }
                } catch (e) {
                    console.error("Firebase Auth Error on startup:", e);
                    setError("Failed to initialize authentication. Check console for configuration/network issues.");
                    setIsAuthReady(true);
                }
            };
            authenticate();

            return () => unsubscribe();
        } catch (e) {
            console.error("Firebase Initialization Failed:", e);
            setError("Firebase initialization failed. Check console for config error.");
            setIsLoading(false);
        }
    }, []);

    // 2. Fetch User Profile & Initiate Trial
    const fetchProfile = useCallback(async () => {
        if (!db || !userId) return;

        const profilePath = `/artifacts/${appId}/users/${userId}/profile/user_data`;
        const profileRef = db.doc(profilePath);

        try {
            const unsub = profileRef.onSnapshot((docSnap) => { 
                if (docSnap.exists) {
                    let data = docSnap.data();
                    
                    // NEW: Ensure subscription status is initialized (30-day free trial for new users)
                    if (!data.subscriptionStatus) {
                        data.subscriptionStatus = 'trial';
                        data.subscriptionStartDate = formatDate(new Date());
                        
                        // Write initial trial status back to Firestore silently
                        profileRef.set({
                            subscriptionStatus: data.subscriptionStatus,
                            subscriptionStartDate: data.subscriptionStartDate,
                        }, { merge: true }).catch(err => console.error("Error setting trial status:", err));
                    }
                    
                    setProfile(data);
                    setProfileForm(data);
                } else {
                    setProfile(null); 
                }
            }, (error) => {
                if (error.code === 'permission-denied') {
                    console.warn("Firestore: Document not found or permission denied, assuming new user profile.");
                    setProfile(null);
                } else {
                    console.error("Error subscribing to profile:", error);
                    setError("Could not load user profile due to connection error.");
                }
            });
            return () => unsub();
        } catch (e) {
            console.error("Error setting up profile listener:", e);
            setError("Could not initialize profile listener.");
        }
        return () => {};
    }, [db, userId]);

    useEffect(() => {
        if (isAuthReady && userId) {
            const cleanup = fetchProfile();
            return () => {
                if (typeof cleanup === 'function') {
                    cleanup();
                }
            };
        }
    }, [isAuthReady, userId, fetchProfile]);


    // 3. Fetch Daily Diet Logs (Real-time) 
    useEffect(() => {
        if (!db || !userId || !profile) return;
        
        const logsPath = `/artifacts/${appId}/users/${userId}/diet_logs`;
        const logsCollectionRef = db.collection(logsPath); 

        const startOfDay = new Date(selectedDate);
        startOfDay.setHours(0, 0, 0, 0);
        const endOfDay = new Date(selectedDate);
        endOfDay.setHours(23, 59, 59, 999);
        
        const startDateStr = startOfDay.toISOString().split('T')[0];
        const endDateStr = endOfDay.toISOString().split('T')[0];

        const q = logsCollectionRef
            .where('date', '>=', startDateStr)
            .where('date', '<=', endDateStr);

        try {
            const unsub = q.onSnapshot((snapshot) => {
                const groupedLogs = new Map(MEAL_TIMES.map(m => [m.key, []])); 
                
                snapshot.docs.forEach(doc => {
                    const log = { id: doc.id, ...doc.data() };
                    const mealKey = log.mealType;
                    if (groupedLogs.has(mealKey)) {
                        groupedLogs.get(mealKey).push(log);
                    }
                });
                
                groupedLogs.forEach(logs => logs.sort((a, b) => (a.timestamp?.seconds || 0) - (b.timestamp?.seconds || 0)));
                
                setLogs(groupedLogs);
            }, (err) => {
                console.error("Error subscribing to diet logs:", err);
                setError("Could not load diet entries.");
            }
            );
            return () => unsub();
        } catch (e) {
            console.error("Firestore query setup error:", e);
        }
        return () => {}; 
    }, [db, userId, profile, selectedDate]);


    // --- Handlers (mostly unchanged) ---
    const handleSignOut = async () => {
        if (!auth) return;
        try {
            await auth.signOut();
        } catch (e) {
            console.error("Error signing out:", e);
            setError("Failed to sign out.");
        }
    };
    
    const handleEditProfile = () => {
        setProfile(null);
    };

    const deleteLogEntry = async (logId) => {
        if (!db || !userId) {
            setError("App not ready or user not authenticated.");
            return;
        }

        if (!window.confirm("Are you sure you want to delete this meal entry?")) {
            return;
        }

        const logPath = `/artifacts/${appId}/users/${userId}/diet_logs/${logId}`;
        const logRef = db.doc(logPath);

        try {
            await logRef.delete();
        } catch (e) {
            console.error("Error deleting log entry:", e);
            setError("Failed to delete meal entry.");
        }
    };

    const handleProfileFormChange = (e) => {
        const { name, value, type } = e.target;
        setProfileForm(prev => ({
            ...prev,
            [name]: type === 'number' ? parseFloat(value) : value
        }));
    };

    const saveProfile = async (e) => {
        e.preventDefault();
        if (!db || !userId) {
            setError("App not ready. Please wait for authentication.");
            return;
        }

        const { gender, weight, height, age, activity, goal } = profileForm;
        
        const bmr = calculateBMR(gender, weight, height, age);
        const tdee = calculateTDEE(bmr, activity);
        const { targetKcal, targetProtein } = calculateTargets(tdee, goal, weight);
        const bmi = calculateBMI(weight, height);

        const fullProfile = {
            ...profileForm,
            bmr: Math.round(bmr),
            tdee: Math.round(tdee),
            targetKcal,
            targetProtein,
            bmi,
            lastUpdated: window.firebase.firestore.FieldValue.serverTimestamp(), 
            // Ensure subscription/trial status is set or maintained
            subscriptionStatus: profile?.subscriptionStatus || 'trial',
            subscriptionStartDate: profile?.subscriptionStartDate || formatDate(new Date()),
        };

        const profilePath = `/artifacts/${appId}/users/${userId}/profile/user_data`;
        const profileRef = db.doc(profilePath); 

        try {
            await profileRef.set(fullProfile); 
            setProfile(fullProfile);
        } catch (e) {
            console.error("Error saving profile:", e);
            setError("Failed to save profile data.");
        }
    };

    const handleMealFormChange = (e) => {
        const { name, value, type } = e.target;
        setMealForm(prev => ({
            ...prev,
            [name]: type === 'number' ? parseFloat(value) : value
        }));
    };

    const logMeal = async (e) => {
        e.preventDefault();
        if (!db || !userId || !profile || mealForm.quantity <= 0) {
            setError("Please fill out the meal details correctly.");
            return;
        }

        const dish = INDIAN_FOOD_DB.find(d => d.name === mealForm.selectedDish);
        if (!dish) {
            setError("Selected dish not found in database.");
            return;
        }

        const factor = mealForm.quantity / dish.serving;
        const totalKcal = Math.round(dish.kcal * factor); 
        const totalProtein = Math.round(dish.protein * factor);

        const newLogEntry = {
            mealType: mealForm.mealType,
            dishName: dish.name,
            quantity: mealForm.quantity, 
            unit: dish.unit,
            kcal: totalKcal,
            protein: totalProtein,
            date: formatDate(new Date()),
            timestamp: window.firebase.firestore.FieldValue.serverTimestamp(), 
        };

        const logsPath = `/artifacts/${appId}/users/${userId}/diet_logs`;
        const logsCollectionRef = db.collection(logsPath); 

        try {
            await logsCollectionRef.add(newLogEntry); 
            setMealForm(prev => ({ ...prev, quantity: 1 }));
        } catch (e) {
            console.error("Error logging meal:", e);
            setError("Failed to log meal entry.");
        }
    };
    
    // --- Computed Values (Unchanged) ---
    const { totalKcalConsumed, totalProteinConsumed, remainingKcal, remainingProtein } = useMemo(() => {
        if (!profile) return { totalKcalConsumed: 0, totalProteinConsumed: 0, remainingKcal: 0, remainingProtein: 0 };

        let totalKcal = 0;
        let totalProtein = 0;

        logs.forEach(logsArray => {
            logsArray.forEach(log => {
                totalKcal += log.kcal;
                totalProtein += log.protein;
            });
        });

        return {
            totalKcalConsumed: totalKcal,
            totalProteinConsumed: totalProtein,
            remainingKcal: profile.targetKcal - totalKcal,
            remainingProtein: profile.targetProtein - totalProtein,
        };
    }, [logs, profile]);

    const kcalProgress = profile ? Math.min(100, (totalKcalConsumed / profile.targetKcal) * 100) : 0;
    const proteinProgress = profile ? Math.min(100, (totalProteinConsumed / profile.targetProtein) * 100) : 0;
    
    const currentDishData = INDIAN_FOOD_DB.find(d => d.name === mealForm.selectedDish);
    
    const previewFactor = mealForm.quantity / (currentDishData?.serving || 1);
    const finalCalculatedKcal = currentDishData
        ? Math.round(currentDishData.kcal * previewFactor)
        : 0;

    const finalCalculatedProtein = currentDishData
        ? Math.round(currentDishData.protein * previewFactor)
        : 0;

    // --- Subscription Status Check ---
    const subscriptionInfo = useMemo(() => getTrialStatus(profile), [profile]);


    // --- Loading and Error UI ---
    if (isLoading || !isAuthReady || !db || !auth) {
        return (
            <div className="app-container flex-center">
                <div className="animate-spin spinner-indigo" style={{ height: '4rem', width: '4rem' }}></div>
                <p className="text-gray-600" style={{ marginLeft: '1rem' }}>Loading application...</p>
            </div>
        );
    }

    if (error) {
        return (
            <div className="error-screen min-h-screen">
                <h2 className="title-lg">Application Error</h2>
                <p>{error}</p>
                <p className="text-sm" style={{ marginTop: '1rem' }}>Please check your network or console for more details.</p>
            </div>
        );
    }
    
    // --- Authentication Check ---
    if (!userId) {
        return <AuthScreen auth={auth} setIsAuthReady={setIsAuthReady} />;
    }

    // --- Profile Setup UI ---
    if (!profile) {
        return (
            <div className="app-container flex-center">
                <div className="auth-card-box">
                    <h1 className="card-title text-indigo-700" style={{ marginBottom: '0.5rem' }}>Welcome to Bulk & Shred Tracker</h1>
                    <p className="text-gray-600" style={{ marginBottom: '1.5rem' }}>Please set up your profile to calculate your personalized nutrition targets.</p>
                    
                    {profileForm.age && <p className="title-md text-amber-600" style={{ marginBottom: '1rem' }}>Editing current profile. Change values below and save to update targets.</p>}

                    <div className="card-content">
                        <form onSubmit={saveProfile}>
                            <div className="grid-form-layout">
                                
                                <div style={{ gridColumn: 'span 2 / span 2' }}>
                                    <label className="form-label">Goal</label>
                                    <select
                                        name="goal"
                                        value={profileForm.goal}
                                        onChange={handleProfileFormChange}
                                        className="form-input"
                                        required
                                    >
                                        <option value="fatloss">Fat Loss</option>
                                        <option value="bulking">Bulking / Muscle Gain</option>
                                    </select>
                                </div>

                                <Input name="age" type="number" label="Age (Years)" value={profileForm.age} onChange={handleProfileFormChange} required min="10" />
                                <Input name="height" type="number" label="Height (cm)" value={profileForm.height} onChange={handleProfileFormChange} required min="100" max="250" />
                                <Input name="weight" type="number" label="Weight (kg)" value={profileForm.weight} onChange={handleProfileFormChange} required min="30" max="300" />
                                
                                <div>
                                    <label className="form-label">Gender</label>
                                    <select
                                        name="gender"
                                        value={profileForm.gender}
                                        onChange={handleProfileFormChange}
                                        className="form-input"
                                        required
                                    >
                                        <option value="male">Male</option>
                                        <option value="female">Female</option>
                                    </select>
                                </div>

                                <div style={{ gridColumn: 'span 2 / span 2' }}>
                                    <label className="form-label">Activity Level</label>
                                    <select
                                        name="activity"
                                        value={profileForm.activity}
                                        onChange={handleProfileFormChange}
                                        className="form-input"
                                        required
                                    >
                                        <option value="sedentary">Sedentary (Little or no exercise)</option>
                                        <option value="light">Lightly Active (Light exercise/sports 1-3 days/week)</option>
                                        <option value="moderate">Moderately Active (Moderate exercise/sports 3-5 days/week)</option>
                                        <option value="very">Very Active (Hard exercise/sports 6-7 days a week)</option>
                                        <option value="extreme">Extremely Active (Hard daily exercise, physical job)</option>
                                    </select>
                                </div>
                            </div>

                            <button
                                type="submit"
                                className="btn btn-primary btn-full-width"
                                style={{ marginTop: '2rem' }}
                            >
                                Calculate & Save Targets
                            </button>
                        </form>
                    </div>
                </div>
            </div>
        );
    }
    
    // --- Subscription Gate ---
    if (subscriptionInfo.status === 'expired') {
        return <SubscriptionScreen db={db} userId={userId} setProfile={setProfile} profile={profile} />;
    }
    // If status is 'trial' or 'active', proceed to dashboard

    // --- Main Application UI ---
    return (
        <div className="app-container">
            <header className="header-bar">
                <div className="header-content">
                    <h1 className="header-title">Bulk & Shred Tracker</h1>
                    <div className="user-info-bar">
                        <p className="user-text">User: <span className="user-badge">{userId ? userId.substring(0, 8) + '...' : 'Guest'}</span></p>
                        
                        {subscriptionInfo.status === 'trial' ? (
                            <p className="subscription-status trial-status">
                                Trial: {subscriptionInfo.remainingDays} days left
                            </p>
                        ) : (
                            <p className="subscription-status active-status">
                                <CheckCircle className="icon-size-4 icon-margin-small" /> Subscribed
                            </p>
                        )}
                        
                        {/* Edit Profile Button (Moved to Header) */}
                        {profile && (
                          <button 
                              onClick={handleEditProfile}
                              className="btn btn-secondary-header"
                              style={{ order: 1 }}
                          >
                              <Edit className="icon-size-4 icon-margin-small" /> Edit Profile
                          </button>
                        )}
                        
                        <button 
                            onClick={handleSignOut}
                            className="btn btn-delete-header"
                            style={{ order: 2 }}
                        >
                            <LogOut className="icon-size-4 icon-margin-small" /> Sign Out
                        </button>
                    </div>
                </div>
            </header>

            <main className="main-content">
                
                <div className="card shadow-md nav-bar-card">
                    <button 
                        onClick={() => {setCurrentView('dashboard'); setSelectedDate(formatDate(new Date()))}}
                        className={`nav-btn ${currentView === 'dashboard' ? 'active' : ''}`}
                    >
                        <Utensils className="icon-size-5 icon-margin" /> Today's Log
                    </button>
                    <button 
                        onClick={() => setCurrentView('history')}
                        className={`nav-btn ${currentView === 'history' ? 'active' : ''}`}
                    >
                        <Calendar className="icon-size-5 icon-margin" /> Diet History
                    </button>
                    <div className="date-picker-container">
                        Date: <input 
                            type="date" 
                            value={selectedDate} 
                            onChange={(e) => setSelectedDate(e.target.value)} 
                            className="form-input date-input"
                        />
                    </div>
                </div>

                {/* --- DASHBOARD VIEW --- */}
                {currentView === 'dashboard' && (
                    <>
                        <h2 className="title-xl border-bottom" style={{ marginBottom: '1rem', paddingBottom: '0.5rem' }}>Daily Summary ({selectedDate})</h2>
                        
                        {/* Targets & BMI Section */}
                        {profile && (
                            <div className="grid-gap-4 lg-grid-4 stat-grid" style={{ marginBottom: '2rem' }}>
                                <StatCard 
                                    icon={Zap} 
                                    title="Target Calories" 
                                    value={profile.targetKcal} 
                                    unit="kcal" 
                                    color="text-indigo-icon"
                                />
                                <StatCard 
                                    icon={Droplets} 
                                    title="Target Protein" 
                                    value={profile.targetProtein} 
                                    unit="g" 
                                    color="text-sky-icon"
                                />
                                <StatCard 
                                    icon={Droplets} 
                                    title="BMI" 
                                    value={profile.bmi} 
                                    unit="" 
                                    color="text-teal-icon"
                                />
                                <StatCard 
                                    icon={Utensils} 
                                    title="BMR / TDEE" 
                                    value={`${profile.bmr}/${profile.tdee}`} 
                                    unit="kcal" 
                                    color="text-yellow-icon"
                                />
                            </div>
                        )}

                        <div className="grid-gap-6 lg-grid-3 main-grid">
                            
                            {/* Col 1: Progress Bars */}
                            {profile && (
                            <div className="card lg-span-2">
                                <h3 className="title-lg border-bottom" style={{ marginBottom: '1rem', paddingBottom: '0.5rem' }}>Macro Progress</h3>
                                
                                <ProgressBar 
                                    label="Calories Consumed" 
                                    current={totalKcalConsumed} 
                                    target={profile.targetKcal} 
                                    progress={kcalProgress}
                                    color="#6366f1" // Indigo 500
                                />
                                <ProgressBar 
                                    label="Protein Consumed" 
                                    current={totalProteinConsumed} 
                                    target={profile.targetProtein} 
                                    progress={proteinProgress}
                                    color="#0ea5e9" // Sky 500
                                />
                                
                                <div className="grid-2 macro-summary-grid">
                                    <div className="macro-box bg-indigo-50">
                                        <p className="text-sm text-indigo-700 font-medium">Remaining Calories</p>
                                        <p className="title-lg font-extrabold text-indigo-900">{remainingKcal} <span className="text-base text-normal">kcal</span></p>
                                    </div>
                                    <div className="macro-box bg-sky-50">
                                        <p className="text-sm text-sky-700 font-medium">Remaining Protein</p>
                                        <p className="title-lg font-extrabold text-sky-900">{remainingProtein} <span className="text-base text-normal">g</span></p>
                                    </div>
                                </div>
                            </div>
                            )}
                            
                            {/* Col 2: Meal Logging Form */}
                            {profile && (
                            <div className="card log-form-container">
                                <h3 className="title-lg border-bottom" style={{ marginBottom: '1rem', paddingBottom: '0.5rem' }}>Log Meal</h3>
                                <form onSubmit={logMeal} className="form-stack-gap">
                                    <div className="form-stack">
                                        <div>
                                            <label className="form-label">Meal Time</label>
                                            <select
                                                name="mealType"
                                                value={mealForm.mealType}
                                                onChange={handleMealFormChange}
                                                className="form-input form-select-padding"
                                            >
                                                {MEAL_TIMES.map(meal => (
                                                    <option key={meal.key} value={meal.key}>{meal.label}</option>
                                                ))}
                                            </select>
                                        </div>
                                        <div>
                                            <label className="form-label">Dish Name</label>
                                            <select
                                                name="selectedDish"
                                                value={mealForm.selectedDish}
                                                onChange={handleMealFormChange}
                                                className="form-input form-select-padding"
                                            >
                                                {INDIAN_FOOD_DB.map(dish => (
                                                    <option key={dish.name} value={dish.name}>{dish.name}</option>
                                                ))}
                                            </select>
                                        </div>
                                        <div>
                                            <label className="form-label">Quantity (in {currentDishData?.unit || 'unit'})</label>
                                            <input
                                                type="number"
                                                name="quantity"
                                                value={mealForm.quantity}
                                                onChange={handleMealFormChange}
                                                className="form-input form-select-padding"
                                                min="0.1"
                                                step="0.1"
                                                required
                                            />
                                        </div>
                                    </div>
                                    
                                    <div className="meal-preview-box">
                                        <p>Est. Calories: <span className="font-bold text-indigo-600">{finalCalculatedKcal} kcal</span></p>
                                        <p>Est. Protein: <span className="font-bold text-sky-600">{finalCalculatedProtein} g</span></p>
                                    </div>

                                    <button
                                        type="submit"
                                        className="btn btn-success btn-full-width"
                                        style={{ marginTop: '1rem' }}
                                    >
                                        <PlusCircle className="icon-size-5 icon-margin"/> Add Item to {MEAL_TIMES.find(m => m.key === mealForm.mealType)?.label}
                                    </button>
                                </form>
                            </div>
                            )}
                        </div>

                        {/* Meal Log List, Grouped by Meal Time */}
                        {profile && (
                        <div className="card log-list-container">
                            <h3 className="title-lg border-bottom" style={{ marginBottom: '1rem', paddingBottom: '0.5rem' }}>Logged Meals for {selectedDate}</h3>
                            <div className="log-list-stack">
                                {MEAL_TIMES.map(meal => (
                                    <div key={meal.key} className="meal-group-box">
                                        <h4 className={`text-md font-bold flex-center border-bottom-light ${meal.color}`} style={{ marginBottom: '0.5rem', paddingBottom: '0.5rem' }}>
                                            <meal.icon className="icon-size-5 icon-margin" />
                                            {meal.label}
                                        </h4>
                                        <ul className="meal-entry-list">
                                            {logs.get(meal.key) && logs.get(meal.key).length > 0 ? (
                                                logs.get(meal.key).map(log => (
                                                    <li key={log.id} className="flex-between meal-entry-item">
                                                        <div className="flex-center log-details-left">
                                                            <p className="log-dish-name">{log.dishName}</p>
                                                            <p className="log-quantity-text">({log.quantity} {log.unit})</p>
                                                        </div>
                                                        <div className="flex-center log-details-right">
                                                            <div className="text-right">
                                                                <p className="log-kcal-value">{log.kcal} kcal</p>
                                                                <p className="log-protein-value">{log.protein} g Protein</p>
                                                            </div>
                                                            <button
                                                                onClick={() => deleteLogEntry(log.id)}
                                                                className="btn-delete-log"
                                                                title="Delete Entry"
                                                            >
                                                                <Trash2 className="icon-size-4" />
                                                            </button>
                                                        </div>
                                                    </li>
                                                ))
                                            ) : (
                                                <p className="no-log-text">No items logged for {meal.label}.</p>
                                            )}
                                        </ul>
                                    </div>
                                ))}
                            </div>
                        </div>
                        )}
                    </>
                )}

                {/* --- HISTORY VIEW --- */}
                {currentView === 'history' && (
                    <div className="card" style={{ padding: '1.5rem' }}>
                        <h2 className="title-xl border-bottom" style={{ marginBottom: '1.5rem', paddingBottom: '0.5rem' }}>Diet History (All Records)</h2>
                        
                        {/* History data rendering is similar to Dashboard log list */}
                        {/* ... (History component would go here) */}
                    </div>
                )}
            </main>
        </div>
    );
};

// Helper components for readability (not full components, just functions used in App)
function Input({ label, name, type, value, onChange, required, min, max }) {
    return (
        <div>
            <label htmlFor={name} className="form-label">{label}</label>
            <input
                type={type}
                name={name}
                id={name}
                value={value || ''}
                onChange={onChange}
                className="form-input"
                required={required}
                min={min}
                max={max}
            />
        </div>
    );
}

function StatCard({ icon: Icon, title, value, unit, color }) {
    return (
        <div className="stat-card">
            <div className={`icon-bg ${color.replace('text', 'bg').replace('-icon', '-100')}`}>
                <Icon className={`icon-size-6 ${color}`} />
            </div>
            <div>
                <p className="text-sm text-gray-500">{title}</p>
                <p className="title-lg text-gray-900">{value}<span className="text-base text-normal ml-1">{unit}</span></p>
            </div>
        </div>
    );
}

function ProgressBar({ label, current, target, progress, color }) {
    const isOver = current > target;
    const displayValue = isOver ? `${current} / ${target} (Over)` : `${current} / ${target}`;
    
    return (
        <div className="progress-container">
            <div className="flex-between progress-label-row">
                <p className="text-sm text-gray-700 font-semibold">{label}</p>
                <p className="text-sm font-bold" style={{ color: isOver ? '#ef4444' : '#4f46e5' }}>{displayValue}</p>
            </div>
            <div className="progress-bar-bg">
                <div 
                    className="progress-bar-fill"
                    style={{ width: `${progress}%`, backgroundColor: isOver ? '#ef4444' : color }}
                ></div>
            </div>
        </div>
    );
}

export default App;