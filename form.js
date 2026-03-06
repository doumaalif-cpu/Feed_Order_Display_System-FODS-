document.addEventListener('DOMContentLoaded', () => {
    const form = document.getElementById('registerForm');
    const errorMessage = document.getElementById('errorMessage');
    const inputs = document.querySelectorAll('input');

    // Add focus effects to input fields
    inputs.forEach(input => {
        input.addEventListener('focus', function() {
            this.parentElement.style.transform = 'scale(1.02)';
        });

        input.addEventListener('blur', function() {
            this.parentElement.style.transform = '';
        });
    });

    // Password toggle functionality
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

    // Make togglePassword function globally available
    window.togglePassword = togglePassword;

    // Form validation
    form.addEventListener('submit', function(e) {
        e.preventDefault();
        
        const username = document.getElementById('username').value.trim();
        const teamName = document.getElementById('teamName').value.trim();
        const password = document.getElementById('password').value;
        const confirmPassword = document.getElementById('confirmPassword').value;

        // Reset error message
        errorMessage.textContent = '';

        // Validate username
        if (username.length < 3) {
            errorMessage.textContent = 'Username must be at least 3 characters long';
            return;
        }

        // Validate team name
        if (teamName.length < 2) {
            errorMessage.textContent = 'Team name must be at least 2 characters long';
            return;
        }

        // Validate password
        if (password.length < 6) {
            errorMessage.textContent = 'Password must be at least 6 characters long';
            return;
        }

        // Validate password match
        if (password !== confirmPassword) {
            errorMessage.textContent = 'Passwords do not match';
            return;
        }

        // If all validations pass, show success message
        errorMessage.style.color = '#4CAF50';
        errorMessage.textContent = 'Registration successful!';

        // Disable form submission
        form.querySelector('button[type="submit"]').disabled = true;

        // You can add your registration logic here
        // For example, sending data to a server
        console.log('Registration data:', {
            username,
            teamName,
            password
        });

        // Optional: Redirect after successful registration
        // setTimeout(() => {
        //     window.location.href = 'success.html';
        // }, 2000);
    });

    // Real-time password match validation
    const passwordInput = document.getElementById('password');
    const confirmPasswordInput = document.getElementById('confirmPassword');

    function validatePasswordMatch() {
        if (confirmPasswordInput.value && passwordInput.value !== confirmPasswordInput.value) {
            confirmPasswordInput.style.borderColor = '#ff3333';
        } else {
            confirmPasswordInput.style.borderColor = '#ddd';
        }
    }

    passwordInput.addEventListener('input', validatePasswordMatch);
    confirmPasswordInput.addEventListener('input', validatePasswordMatch);
}); 