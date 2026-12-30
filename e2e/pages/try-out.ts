import { mount } from 'svelte';
import '../../src/app.css';
import TryOutBoard from './TryOutBoard.svelte';

mount(TryOutBoard, { target: document.getElementById('app')! });
