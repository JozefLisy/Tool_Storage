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
