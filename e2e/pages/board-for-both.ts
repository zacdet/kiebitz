import { mount } from 'svelte';
import '../../src/app.css';
import BoardForBoth from './BoardForBoth.svelte';

mount(BoardForBoth, { target: document.getElementById('app')! });
