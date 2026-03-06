document.addEventListener('DOMContentLoaded', () => {
    const loginForm = document.getElementById('loginForm');
    const loginError = document.getElementById('loginError');
    const API_URL = 'http://localhost:8080/api';
    const usernameInput = document.getElementById('loginUsername');
    const suggestionsBox = document.getElementById('usernameSuggestions');

    // ==============================
    // Fetch all usernames from backend (SQL)
    // ==============================
    let cachedUsernames = [];

    async function fetchUsernames() {
        try {
            const response = await fetch('http://localhost:8080/suggestions/usernames');
            if (!response.ok) throw new Error('Failed to fetch usernames');
            const data = await response.json();
            cachedUsernames = data.map(u => u.Username); // hanya ambil nama
        } catch (error) {
            console.error('Error fetching usernames:', error);
        }
    }

    // Load usernames dari SQL masa page load
    fetchUsernames();

    // ==============================
    // Show suggestions list
    // ==============================
    function showSuggestions(list) {
        suggestionsBox.innerHTML = '';
        if (!list || list.length === 0) {
            suggestionsBox.style.display = 'none';
            return;
        }

        list.forEach(username => {
            const div = document.createElement('div');
            div.className = 'suggestion-item';
            div.textContent = username;
            div.addEventListener('click', () => {
                usernameInput.value = username;
                suggestionsBox.style.display = 'none';
            });
            suggestionsBox.appendChild(div);
        });

        suggestionsBox.style.display = 'block';
    }

    // ==============================
    // Show all suggestions (default)
    // ==============================
    function showAllSuggestions() {
        showSuggestions(cachedUsernames);
    }

    // ==============================
    // Event: Fokus → Tunjuk semua user
    // ==============================
    usernameInput.addEventListener('focus', () => {
        if (cachedUsernames.length > 0) {
            showAllSuggestions();
        }
    });

    // ==============================
    // Event: Taip → Filter nama
    // ==============================
    usernameInput.addEventListener('input', () => {
        const query = usernameInput.value.toLowerCase().trim();

        if (query === '') {
            showAllSuggestions();
            return;
        }

        const filtered = cachedUsernames.filter(u =>
            u.toLowerCase().includes(query)
        );

        showSuggestions(filtered);
    });

    // ==============================
    // Event: Klik luar → Tutup dropdown
    // ==============================
    document.addEventListener('click', (e) => {
        if (!e.target.closest('.username-wrapper')) {
            suggestionsBox.style.display = 'none';
        }
    });

    // ==============================
    // Login handler
    // ==============================
    loginForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        const username = usernameInput.value.trim();
        const password = document.getElementById('loginPassword').value.trim();

        loginError.textContent = '';
        loginError.style.color = 'red';

        if (!username || !password) {
            loginError.textContent = 'Please enter both username and password';
            return;
        }

        try {
            loginError.textContent = 'Checking credentials...';
            const response = await fetch(`${API_URL}/login6`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ Username: username, Password: password })
            });

            const data = await response.json();

            if (response.ok) {
                loginError.style.color = 'green';
                loginError.textContent = 'Login successful! Redirecting...';
                setTimeout(() => {
                    window.location.href = 'table6.html';
                }, 1000);
            } else {
                loginError.textContent = data.error || 'Invalid username or password.';
                document.getElementById('loginPassword').value = '';
            }
        } catch (error) {
            console.error('Login error:', error);
            loginError.textContent = 'Cannot connect to server.';
        }
    });
});

// ==============================
// Toggle Password Visibility
// ==============================
function togglePassword(inputId) {
    const passwordInput = document.getElementById(inputId);
    const toggleIcon = passwordInput.nextElementSibling;
    if (passwordInput.type === 'password') {
        passwordInput.type = 'text';
        toggleIcon.classList.replace('fa-eye-slash', 'fa-eye');
    } else {
        passwordInput.type = 'password';
        toggleIcon.classList.replace('fa-eye', 'fa-eye-slash');
    }
}
