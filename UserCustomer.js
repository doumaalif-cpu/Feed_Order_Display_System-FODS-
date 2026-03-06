document.addEventListener('DOMContentLoaded', () => {
    // Add click animations to buttons
    const buttons = document.querySelectorAll('.selection-button');
    
    buttons.forEach(button => {
        button.addEventListener('click', function(e) {
            // Add click effect
            this.style.transform = 'scale(0.95)';
            setTimeout(() => {
                this.style.transform = '';
            }, 100);
        });
    });
}); 