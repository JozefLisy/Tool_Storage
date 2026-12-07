import './style.css';
import { registerSW } from 'virtual:pwa-register';

if (!import.meta.env.DEV) {
	registerSW({
		immediate: true,
		onRegisterError(error) {
			console.error('Registrácia PWA zlyhala:', error);
		},
	});
}

let activeControl = null;

function closePanel(restoreFocus = false) {
	if (!activeControl) return;

	const { trigger, panel } = activeControl;
	activeControl = null;
	panel.hidden = true;
	trigger.setAttribute('aria-expanded', 'false');
	if (restoreFocus) trigger.focus({ preventScroll: true });
}

document.querySelectorAll('.floating-control').forEach((root) => {
	const trigger = root.querySelector('.floating-trigger');
	const panel = document.getElementById(trigger.getAttribute('aria-controls'));
	const closeButton = panel.querySelector('[data-close-panel]');
	const control = { root, trigger, panel };

	trigger.addEventListener('click', () => {
		if (activeControl === control) {
			closePanel(true);
			return;
		}

		closePanel();
		activeControl = control;
		panel.hidden = false;
		trigger.setAttribute('aria-expanded', 'true');
		closeButton.focus({ preventScroll: true });
	});

	closeButton.addEventListener('click', () => closePanel(true));
});

document.addEventListener('pointerdown', (event) => {
	if (activeControl && !activeControl.root.contains(event.target)) {
		closePanel();
	}
});

document.addEventListener('focusin', (event) => {
	if (activeControl && !activeControl.root.contains(event.target)) {
		closePanel();
	}
});

document.addEventListener('keydown', (event) => {
	if (event.key === 'Escape' && activeControl) {
		event.preventDefault();
		closePanel(true);
	}
});
