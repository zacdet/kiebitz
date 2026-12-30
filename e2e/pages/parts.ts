import { mount } from 'svelte';
import '../../src/app.css';
import Parts from './Parts.svelte';

mount(Parts, { target: document.getElementById('app')! });
