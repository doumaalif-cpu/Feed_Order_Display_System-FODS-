// Toggle password visibility
function togglePassword(inputId) {
    const passwordInput = document.getElementById(inputId);
    const toggleIcon = passwordInput.nextElementSibling;
    
    if (passwordInput.type === 'password') {
        passwordInput.type = 'text';
        toggleIcon.classList.remove('fa-eye-slash');
        toggleIcon.classList.add('fa-eye');
    } else {
        passwordInput.type = 'password';
        toggleIcon.classList.remove('fa-eye');
        toggleIcon.classList.add('fa-eye-slash');
    }
}

// Save form data to localStorage
function saveToLocalStorage(formData) {
    try {
        localStorage.setItem('userRegistration', JSON.stringify({
            Username: formData.Username,
            Team: formData.Team,
            Password: formData.Password
        }));
    } catch (error) {
        console.error('Error saving to localStorage:', error);
    }
}

// Clear form data from localStorage
function clearLocalStorage() {
    try {
        localStorage.removeItem('userRegistration');
    } catch (error) {
        console.error('Error clearing localStorage:', error);
    }
}

// Transfer localStorage data to SQL Server
async function transferToDatabase() {
    try {
        // Get data from localStorage
        const storedData = localStorage.getItem('userRegistration');
        if (!storedData) {
            console.error('No data found in localStorage');
            return false;
        }

        const userData = JSON.parse(storedData);
        
        // Send data to server
        const response = await fetch('http://localhost:8080/register', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json'
            },
            body: JSON.stringify(userData)
        });

        const data = await response.json();

        if (response.ok) {
            console.log('Data transferred successfully:', data.message);
            // Clear localStorage after successful transfer
            clearLocalStorage();
            return true;
        } else {
            console.error('Transfer failed:', data.error);
            return false;
        }
    } catch (error) {
        console.error('Error during transfer:', error);
        return false;
    }
}

// Form validation
function validateForm(Username, Team, Password, confirmPassword) {
    if (!Username || Username.trim() === '') {
        return 'Username is required';
    }
    if (!Team || Team.trim() === '') {
        return 'Team name is required';
    }
    if (!Password || Password.length < 6) {
        return 'Password must be at least 6 characters long';
    }
    if (Password !== confirmPassword) {
        return 'Passwords do not match';
    }
    return null;
}

// Form submission handler
document.getElementById('registerForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    
    const formData = {
        Username: document.getElementById('username').value.trim(),
        Team: document.getElementById('teamName').value.trim(),
        Password: document.getElementById('password').value
    };
    const confirmPassword = document.getElementById('confirmPassword').value;
    const errorMessage = document.getElementById('errorMessage');
    
    // Reset error message
    errorMessage.textContent = '';
    
    // Validate form inputs
    const validationError = validateForm(formData.Username, formData.Team, formData.Password, confirmPassword);
    if (validationError) {
        errorMessage.style.color = '#ff3333';
        errorMessage.textContent = validationError;
        return;
    }
    
    try {
        // Save form data to localStorage
        saveToLocalStorage(formData);
        
        // Transfer data from localStorage to database
        const transferSuccess = await transferToDatabase();
        
        if (transferSuccess) {
            // Show success message
            errorMessage.style.color = '#4CAF50';
            errorMessage.textContent = 'Registration successful! Redirecting...';
            
            // Clear form
            document.getElementById('registerForm').reset();
            
            // Redirect after successful registration
            setTimeout(() => {
                window.location.href = 'MainPage.html';
            }, 2000);
        } else {
            errorMessage.style.color = '#ff3333';
            errorMessage.textContent = 'Failed to transfer data to database. Please try again.';
        }
    } catch (error) {
        // Handle network or server errors
        errorMessage.style.color = '#ff3333';
        errorMessage.textContent = 'Connection error. Please check if the server is running.';
        console.error('Registration error:', error);
    }
}); 